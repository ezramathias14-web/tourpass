// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/token/ERC721/extensions/ERC721Enumerable.sol";
import "@openzeppelin/contracts/token/common/ERC2981.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/utils/Pausable.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

/**
 * TourPass V2 prototype contract.
 * - Admin-configured prices and capacity per visit slot.
 * - ERC-20 payment in a testnet token.
 * - One identity commitment per slot (no raw NIK on-chain).
 * - Maximum 4 tickets per mint transaction.
 * - All post-mint NFT transfers are blocked except controlled transferName/resale.
 * - Gatekeepers are authorized per slot.
 *
 * This is a testnet prototype, not a production-audited contract.
 */
contract TourPassNFTV2 is ERC721Enumerable, ERC2981, Ownable, ReentrancyGuard, Pausable {
    using SafeERC20 for IERC20;

    uint256 public constant MAX_TICKETS_PER_ORDER = 4;
    uint8 public constant MAX_TRANSFERS = 1;
    uint96 public constant ROYALTY_BPS = 500;

    struct VisitSlot {
        string destinationId;
        string visitDate;
        string slotTime;
        address paymentToken;
        uint256 price;
        uint256 capacity;
        uint256 minted;
        bool active;
    }

    struct PassData {
        bytes32 slotKey;
        bytes32 identityCommitment;
        uint256 originalPrice;
        uint256 listPrice;
        uint64 redeemedAt;
        uint8 transferCount;
        bool redeemed;
        string metadataURI;
    }

    address public immutable conservationTreasury;
    uint256 private nextTokenId = 1;
    bool private controlledTransfer;

    mapping(address => bool) public acceptedStablecoin;
    mapping(bytes32 => VisitSlot) public visitSlots;
    mapping(uint256 => PassData) public passes;
    mapping(bytes32 => bool) public identityUsed;
    mapping(bytes32 => mapping(address => bool)) public slotGatekeepers;

    event VisitSlotConfigured(bytes32 indexed slotKey, uint256 price, uint256 capacity, bool active);
    event PassMinted(uint256 indexed tokenId, address indexed recipient, bytes32 indexed slotKey, uint256 price);
    event PassRedeemed(uint256 indexed tokenId, address indexed gatekeeper, bytes32 indexed slotKey, uint256 timestamp);
    event PassNameTransferred(uint256 indexed tokenId, address indexed from, address indexed to);
    event PassListed(uint256 indexed tokenId, uint256 price);
    event PassResold(uint256 indexed tokenId, address indexed seller, address indexed buyer, uint256 price);

    constructor(address treasury)
        ERC721("Nusantara Smart TourPass", "TPASS")
        Ownable(msg.sender)
    {
        require(treasury != address(0), "Invalid treasury");
        conservationTreasury = treasury;
        _setDefaultRoyalty(treasury, ROYALTY_BPS);
    }

    function configureVisitSlot(
        bytes32 slotKey,
        string calldata destinationId,
        string calldata visitDate,
        string calldata slotTime,
        address paymentToken,
        uint256 price,
        uint256 capacity,
        bool active
    ) external onlyOwner {
        require(slotKey != bytes32(0), "Invalid slot key");
        require(bytes(destinationId).length > 0, "Destination required");
        require(acceptedStablecoin[paymentToken], "Unsupported payment token");
        require(price > 0 && capacity > 0, "Invalid price/capacity");

        VisitSlot storage slot = visitSlots[slotKey];
        require(capacity >= slot.minted, "Capacity below minted");

        slot.destinationId = destinationId;
        slot.visitDate = visitDate;
        slot.slotTime = slotTime;
        slot.paymentToken = paymentToken;
        slot.price = price;
        slot.capacity = capacity;
        slot.active = active;

        emit VisitSlotConfigured(slotKey, price, capacity, active);
    }

    function setAcceptedStablecoin(address token, bool accepted) external onlyOwner {
        require(token != address(0), "Invalid token");
        acceptedStablecoin[token] = accepted;
    }

    function setSlotGatekeeper(bytes32 slotKey, address gatekeeper, bool authorized) external onlyOwner {
        require(gatekeeper != address(0), "Invalid gatekeeper");
        slotGatekeepers[slotKey][gatekeeper] = authorized;
    }

    function mintPasses(
        bytes32 slotKey,
        address[] calldata recipients,
        bytes32[] calldata identityCommitments,
        string[] calldata metadataURIs
    ) external nonReentrant whenNotPaused returns (uint256[] memory tokenIds) {
        VisitSlot storage slot = visitSlots[slotKey];
        uint256 count = recipients.length;

        require(slot.active, "Visit slot inactive");
        require(count > 0 && count <= MAX_TICKETS_PER_ORDER, "Order must contain 1-4 tickets");
        require(identityCommitments.length == count && metadataURIs.length == count, "Array length mismatch");
        require(slot.minted + count <= slot.capacity, "Visit slot sold out");

        uint256 totalPrice = slot.price * count;
        IERC20(slot.paymentToken).safeTransferFrom(msg.sender, conservationTreasury, totalPrice);

        tokenIds = new uint256[](count);
        for (uint256 i = 0; i < count; i++) {
            require(recipients[i] != address(0), "Invalid recipient");
            require(identityCommitments[i] != bytes32(0), "Empty identity commitment");

            bytes32 identityKey = keccak256(abi.encode(slotKey, identityCommitments[i]));
            require(!identityUsed[identityKey], "Identity already has pass for this slot");
            identityUsed[identityKey] = true;

            uint256 tokenId = nextTokenId++;
            passes[tokenId] = PassData({
                slotKey: slotKey,
                identityCommitment: identityCommitments[i],
                originalPrice: slot.price,
                listPrice: 0,
                redeemedAt: 0,
                transferCount: 0,
                redeemed: false,
                metadataURI: metadataURIs[i]
            });

            _safeMint(recipients[i], tokenId);
            _setTokenRoyalty(tokenId, conservationTreasury, ROYALTY_BPS);
            tokenIds[i] = tokenId;
            emit PassMinted(tokenId, recipients[i], slotKey, slot.price);
        }

        slot.minted += count;
    }

    function transferName(uint256 tokenId, address to, bytes32 newIdentityCommitment)
        external
        whenNotPaused
    {
        require(ownerOf(tokenId) == msg.sender, "Not token owner");
        require(to != address(0), "Invalid recipient");

        PassData storage pass = passes[tokenId];
        require(!pass.redeemed, "Ticket already redeemed");
        require(pass.transferCount < MAX_TRANSFERS, "Transfer limit reached");
        require(newIdentityCommitment != bytes32(0), "Empty identity commitment");

        bytes32 oldKey = keccak256(abi.encode(pass.slotKey, pass.identityCommitment));
        bytes32 newKey = keccak256(abi.encode(pass.slotKey, newIdentityCommitment));
        require(!identityUsed[newKey], "Recipient identity already has pass");

        identityUsed[oldKey] = false;
        identityUsed[newKey] = true;
        pass.identityCommitment = newIdentityCommitment;
        pass.transferCount += 1;

        _controlledTransfer(msg.sender, to, tokenId);
        emit PassNameTransferred(tokenId, msg.sender, to);
    }

    function listForResale(uint256 tokenId, uint256 askingPrice) external whenNotPaused {
        require(ownerOf(tokenId) == msg.sender, "Not token owner");
        PassData storage pass = passes[tokenId];
        require(!pass.redeemed, "Ticket already redeemed");
        require(pass.transferCount < MAX_TRANSFERS, "Transfer limit reached");
        require(askingPrice > 0 && askingPrice <= pass.originalPrice, "Resale price exceeds original");
        pass.listPrice = askingPrice;
        emit PassListed(tokenId, askingPrice);
    }

    function cancelResale(uint256 tokenId) external {
        require(ownerOf(tokenId) == msg.sender, "Not token owner");
        passes[tokenId].listPrice = 0;
    }

    function buyResale(uint256 tokenId, bytes32 buyerIdentityCommitment)
        external
        nonReentrant
        whenNotPaused
    {
        PassData storage pass = passes[tokenId];
        uint256 price = pass.listPrice;
        require(price > 0, "Not listed");
        require(!pass.redeemed, "Ticket already redeemed");
        require(pass.transferCount < MAX_TRANSFERS, "Transfer limit reached");
        require(buyerIdentityCommitment != bytes32(0), "Empty identity commitment");

        bytes32 oldKey = keccak256(abi.encode(pass.slotKey, pass.identityCommitment));
        bytes32 newKey = keccak256(abi.encode(pass.slotKey, buyerIdentityCommitment));
        require(!identityUsed[newKey], "Buyer identity already has pass");

        address seller = ownerOf(tokenId);
        VisitSlot storage slot = visitSlots[pass.slotKey];
        uint256 royalty = (price * ROYALTY_BPS) / 10000;
        uint256 sellerAmount = price - royalty;

        pass.listPrice = 0;
        pass.transferCount += 1;
        identityUsed[oldKey] = false;
        identityUsed[newKey] = true;
        pass.identityCommitment = buyerIdentityCommitment;

        IERC20(slot.paymentToken).safeTransferFrom(msg.sender, conservationTreasury, royalty);
        IERC20(slot.paymentToken).safeTransferFrom(msg.sender, seller, sellerAmount);
        _controlledTransfer(seller, msg.sender, tokenId);

        emit PassResold(tokenId, seller, msg.sender, price);
    }

    function redeemTicket(uint256 tokenId, bytes32 expectedSlotKey)
        external
        whenNotPaused
    {
        require(slotGatekeepers[expectedSlotKey][msg.sender] || msg.sender == owner(), "Unauthorized gatekeeper");
        require(_ownerOf(tokenId) != address(0), "Unknown token");

        PassData storage pass = passes[tokenId];
        require(pass.slotKey == expectedSlotKey, "Wrong visit slot");
        require(!pass.redeemed, "Ticket already redeemed");

        pass.redeemed = true;
        pass.redeemedAt = uint64(block.timestamp);
        pass.listPrice = 0;

        emit PassRedeemed(tokenId, msg.sender, expectedSlotKey, block.timestamp);
    }

    function getPass(uint256 tokenId) external view returns (PassData memory) {
        ownerOf(tokenId);
        return passes[tokenId];
    }

    function tokenURI(uint256 tokenId) public view override returns (string memory) {
        ownerOf(tokenId);
        return passes[tokenId].metadataURI;
    }

    function pause() external onlyOwner { _pause(); }
    function unpause() external onlyOwner { _unpause(); }

    function _controlledTransfer(address from, address to, uint256 tokenId) internal {
        controlledTransfer = true;
        _transfer(from, to, tokenId);
        controlledTransfer = false;
    }

    function _update(address to, uint256 tokenId, address auth)
        internal
        override(ERC721Enumerable)
        returns (address)
    {
        address from = _ownerOf(tokenId);
        if (from != address(0) && to != address(0)) {
            require(controlledTransfer, "Use TourPass transfer flow");
        }
        return super._update(to, tokenId, auth);
    }

    function supportsInterface(bytes4 interfaceId)
        public
        view
        override(ERC721Enumerable, ERC2981)
        returns (bool)
    {
        return super.supportsInterface(interfaceId);
    }
}
