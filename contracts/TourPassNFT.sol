// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC721/extensions/ERC721Enumerable.sol";
import "@openzeppelin/contracts/token/common/ERC2981.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

/**
 * @title TourPassNFT - Tiket Masuk Pintar Berbasis Blockchain Nusantara
 * @notice Tugas Mata Kuliah Teknologi Blockchain & Smart Contract
 * @dev Implementasi ERC-721 terikat NIK dengan proteksi anti-calo (tanpa mark-up, 1 NIK 1 tiket) & royalti konservasi (5%)
 */
contract TourPassNFT is ERC721Enumerable, ERC2981, Ownable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    uint256 private _nextTokenId = 1042;
    
    // Alamat dompet perbendaharaan Dana Konservasi Balai Taman Nasional
    address public conservationTreasury;

    // Stablecoin yang diterima sebagai alat bayar (IDRX, USDC, USDT)
    mapping(address => bool) public acceptedStablecoin;
    
    // Anti-calo: harga pengalihan tidak boleh melebihi harga beli asli (0% mark-up)
    uint256 public constant MAX_MARKUP_PERCENT = 0;

    // Anti-calo: batas tiket per transaksi & pengalihan nama per tiket
    uint256 public constant MAX_TICKETS_PER_ORDER = 4;
    uint8 public constant MAX_TRANSFERS = 1;
    
    // Royalti konservasi balai (500 basis points = 5%)
    uint96 public constant ROYALTY_BPS = 500;

    struct PassData {
        string destId;
        string visitDate;
        string slotTime;
        bytes32 nikHash;        // Hash keccak256(NIK + Salt) untuk privasi data wisatawan
        address payToken;       // Stablecoin yang dipakai membayar
        uint256 originalPrice;  // Harga resmi dalam satuan terkecil payToken
        uint256 listPrice;      // Harga pasar sekunder (jika dijual kembali)
        bool isRedeemed;        // Status pemakaian di pintu gerbang loket
        uint256 redeemedAt;     // Timestamp blok saat tiket discan ranger
        string ipfsMetadataUri; // URI metadata desentralisasi IPFS
        uint8 transferCount;    // Jumlah pengalihan nama yang sudah dilakukan
    }

    mapping(uint256 => PassData) public passes;
    // Anti-calo: keccak256(nikHash, destId, visitDate) => sudah memegang tiket
    mapping(bytes32 => bool) public nikHasPass;
    mapping(address => bool) public authorizedGatekeepers; // Alamat resmi ranger/pos

    event PassMinted(uint256 indexed tokenId, address indexed recipient, string destId, uint256 price);
    event PassRedeemed(uint256 indexed tokenId, address indexed gatekeeper, uint256 timestamp);
    event PassListed(uint256 indexed tokenId, uint256 price);
    event PassResold(uint256 indexed tokenId, address indexed oldOwner, address indexed newOwner, uint256 price);

    constructor(address _treasury) ERC721("Nusantara Smart TourPass", "TPASS") Ownable(msg.sender) {
        conservationTreasury = _treasury;
        _setDefaultRoyalty(_treasury, ROYALTY_BPS);
    }

    modifier onlyGatekeeper() {
        require(authorizedGatekeepers[msg.sender] || msg.sender == owner(), "Caller bukan petugas resmi loket");
        _;
    }

    /**
     * @notice Cetak (mint) tiket baru, dibayar dengan stablecoin.
     * Wisatawan memanggil payToken.approve(kontrak, price) terlebih dahulu.
     */
    function mintPass(
        address payToken,
        uint256 price,
        address to,
        string calldata destId,
        string calldata visitDate,
        string calldata slotTime,
        bytes32 nikHash,
        string calldata ipfsUri
    ) external nonReentrant returns (uint256) {
        require(acceptedStablecoin[payToken], "Stablecoin tidak didukung");
        bytes32 visitKey = keccak256(abi.encodePacked(nikHash, destId, visitDate));
        require(!nikHasPass[visitKey], "AntiCalo: NIK sudah memegang tiket untuk kunjungan ini");
        nikHasPass[visitKey] = true;

        // Tarik pembayaran stablecoin langsung ke rekening konservasi balai
        IERC20(payToken).safeTransferFrom(msg.sender, conservationTreasury, price);

        uint256 tokenId = _nextTokenId++;
        _safeMint(to, tokenId);

        passes[tokenId] = PassData({
            destId: destId,
            visitDate: visitDate,
            slotTime: slotTime,
            nikHash: nikHash,
            payToken: payToken,
            originalPrice: price,
            listPrice: 0,
            isRedeemed: false,
            redeemedAt: 0,
            ipfsMetadataUri: ipfsUri,
            transferCount: 0
        });

        // Set EIP-2981 royalty ke bendahara taman nasional
        _setTokenRoyalty(tokenId, conservationTreasury, ROYALTY_BPS);

        emit PassMinted(tokenId, to, destId, price);
        return tokenId;
    }

    /**
     * @notice Validasi tiket di pintu gerbang oleh petugas ranger
     * Mengubah state isRedeemed menjadi true secara permanen (mencegah double-spend)
     */
    function redeemTicket(uint256 tokenId) external onlyGatekeeper {
        require(_ownerOf(tokenId) != address(0), "Token tidak ditemukan");
        PassData storage pass = passes[tokenId];
        require(!pass.isRedeemed, "REVERT: Tiket sudah pernah divalidasi (Double-Spend Terdeteksi)");

        pass.isRedeemed = true;
        pass.redeemedAt = block.timestamp;
        pass.listPrice = 0; // Hapus dari listing sekunder jika ada

        emit PassRedeemed(tokenId, msg.sender, block.timestamp);
    }

    /**
     * @notice Pasang tiket di bursa sekunder, harga maksimal = harga beli asli (Anti-Calo)
     */
    function listForResale(uint256 tokenId, uint256 askingPrice) external {
        require(ownerOf(tokenId) == msg.sender, "Bukan pemilik token");
        PassData storage pass = passes[tokenId];
        require(!pass.isRedeemed, "Tiket yang sudah dipakai tidak dapat dijual kembali");

        uint256 maxAllowedPrice = pass.originalPrice + (pass.originalPrice * MAX_MARKUP_PERCENT / 100);
        require(askingPrice <= maxAllowedPrice, "AntiCalo: Harga melebihi harga beli asli");
        require(pass.transferCount < MAX_TRANSFERS, "AntiCalo: Tiket sudah pernah dialihkan");

        pass.listPrice = askingPrice;
        emit PassListed(tokenId, askingPrice);
    }

    /**
     * @notice Pembelian kembali dari pasar sekunder dengan pemotongan royalti konservasi
     */
    function buyResale(uint256 tokenId) external nonReentrant {
        PassData storage pass = passes[tokenId];
        require(pass.listPrice > 0, "Tiket tidak sedang dijual");
        require(!pass.isRedeemed, "Tiket sudah hangus");
        uint256 price = pass.listPrice;

        address seller = ownerOf(tokenId);
        uint256 royalty = (pass.listPrice * ROYALTY_BPS) / 10000;
        uint256 sellerPayout = pass.listPrice - royalty;

        pass.listPrice = 0;
        pass.transferCount += 1;
        _transfer(seller, msg.sender, tokenId);

        // Pembeli membayar dengan stablecoin yang sama seperti pembelian awal
        IERC20 token = IERC20(pass.payToken);
        token.safeTransferFrom(msg.sender, conservationTreasury, royalty); // royalti 5% konservasi
        token.safeTransferFrom(msg.sender, seller, sellerPayout);          // sisanya ke penjual

        emit PassResold(tokenId, seller, msg.sender, price);
    }

    /**
     * @notice Pengalihan nama resmi: tiket diikat ulang ke NIK penerima (QR lama otomatis tidak berlaku)
     */
    function transferName(uint256 tokenId, address to, bytes32 newNikHash) external {
        require(ownerOf(tokenId) == msg.sender, "Bukan pemilik token");
        PassData storage pass = passes[tokenId];
        require(!pass.isRedeemed, "Tiket sudah dipakai");
        require(pass.transferCount < MAX_TRANSFERS, "AntiCalo: Tiket sudah pernah dialihkan");

        bytes32 oldKey = keccak256(abi.encodePacked(pass.nikHash, pass.destId, pass.visitDate));
        bytes32 newKey = keccak256(abi.encodePacked(newNikHash, pass.destId, pass.visitDate));
        require(!nikHasPass[newKey], "AntiCalo: NIK penerima sudah memegang tiket kunjungan ini");

        nikHasPass[oldKey] = false;
        nikHasPass[newKey] = true;
        pass.nikHash = newNikHash;
        pass.transferCount += 1;
        _transfer(msg.sender, to, tokenId);
    }

    function setAcceptedStablecoin(address token, bool status) external onlyOwner {
        acceptedStablecoin[token] = status;
    }

    function setGatekeeper(address gatekeeper, bool status) external onlyOwner {
        authorizedGatekeepers[gatekeeper] = status;
    }

    function tokenURI(uint256 tokenId) public view override returns (string memory) {
        _requireOwned(tokenId);
        return passes[tokenId].ipfsMetadataUri;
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
