export interface BlockchainBlock {
  blockNumber: number;
  blockHash: string;
  parentHash: string;
  timestamp: string;
  txCount: number;
  miner: string;
  gasUsed: string;
  gasLimit: string;
  baseFee: string;
}

export interface BlockchainTransaction {
  txHash: string;
  blockNumber: number;
  timestamp: string;
  from: string;
  to: string;
  method: 'mintPass' | 'redeemTicket' | 'listSecondary' | 'buySecondary' | 'transferFrom' | 'transferName';
  tokenId: number;
  destName: string;
  valueEth: string;
  gasFee: string;
  status: 'SUCCESS' | 'REVERTED';
  details: string;
}

export const SMART_CONTRACT = {
  name: 'TourPassNFT',
  symbol: 'TPASS',
  address: '0x89205A3A3b2A556108d02e08E4162eAfA6c2e391',
  standard: 'ERC-721 + EIP-2981 (Royalties) + ERC-4337 (Account Abstraction)',
  network: 'Polygon Amoy Testnet (Chain ID: 80002)',
  rpcUrl: 'https://rpc-amoy.polygon.technology',
  explorerBaseUrl: 'https://amoy.polygonscan.com',
  treasuryAddress: '0x3D92C18e5D71C8F01bA4172449F3087Db5eE1234',
  maxMarkupPercentage: 0, // Anti-calo: pengalihan maksimal sama dengan harga beli asli
  conservationRoyaltyBps: 500, // 5% (500 basis points)
  solidityCode: `// SPDX-License-Identifier: MIT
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
}`
};

export const INITIAL_BLOCKS: BlockchainBlock[] = [
  {
    blockNumber: 18492025,
    blockHash: '0x7f9a8b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a',
    parentHash: '0x1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b',
    timestamp: 'Baru saja (12 dtk lalu)',
    txCount: 3,
    miner: 'Polygon PoS Validator #04 (Nusantara Node)',
    gasUsed: '1,420,180 (47.3%)',
    gasLimit: '30,000,000',
    baseFee: '28.4 Gwei'
  },
  {
    blockNumber: 18492024,
    blockHash: '0x1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b',
    parentHash: '0x4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a',
    timestamp: '15 dtk lalu',
    txCount: 4,
    miner: 'Polygon PoS Validator #12',
    gasUsed: '1,890,440 (63.0%)',
    gasLimit: '30,000,000',
    baseFee: '27.9 Gwei'
  },
  {
    blockNumber: 18492023,
    blockHash: '0x4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a',
    parentHash: '0x9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c0d',
    timestamp: '32 dtk lalu',
    txCount: 2,
    miner: 'Polygon PoS Validator #08',
    gasUsed: '940,210 (31.3%)',
    gasLimit: '30,000,000',
    baseFee: '26.8 Gwei'
  },
  {
    blockNumber: 18492022,
    blockHash: '0x9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c0d',
    parentHash: '0x3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d',
    timestamp: '1 mnt lalu',
    txCount: 6,
    miner: 'Polygon PoS Validator #01',
    gasUsed: '2,450,110 (81.6%)',
    gasLimit: '30,000,000',
    baseFee: '29.1 Gwei'
  }
];

export const INITIAL_TRANSACTIONS: BlockchainTransaction[] = [
  {
    txHash: '0x4f82a9b1c7e63d20a845ef92b0c14da956271b83e40d8792015fa63cb7198c21',
    blockNumber: 18492024,
    timestamp: '15 dtk lalu',
    from: '0x71C8341E343A125f448cDcf8198f8286a88fa48F',
    to: SMART_CONTRACT.address,
    method: 'mintPass',
    tokenId: 1042,
    destName: 'Gunung Bromo & Lautan Pasir',
    valueEth: '150.000 IDRX (~Rp 150.000)',
    gasFee: '0.00042 MATIC',
    status: 'SUCCESS',
    details: 'Cetak Tiket NFT #1042 untuk Wisatawan Ezra M. · Kuota Pos Cemoro Lawang'
  },
  {
    txHash: '0x8192fa09c84e1b765239a04db26f1839e578c90184b25e7910384a29c4819d02',
    blockNumber: 18492022,
    timestamp: '1 mnt lalu',
    from: '0x3D92C18e5D71C8F01bA4172449F3087Db5eE1234',
    to: SMART_CONTRACT.address,
    method: 'redeemTicket',
    tokenId: 1041,
    destName: 'Candi Borobudur',
    valueEth: '0 MATIC',
    gasFee: '0.00028 MATIC',
    status: 'SUCCESS',
    details: 'Validasi Check-in Pos Gerbang Utama BKB · Tiket status -> REDEEMED'
  },
  {
    txHash: '0x29c73810a9528e19c0498b5a71c82093e4f610928374a58b610c92847a610b29',
    blockNumber: 18492020,
    timestamp: '5 mnt lalu',
    from: '0x99248A1847c01bA7163819284719283471928374',
    to: SMART_CONTRACT.address,
    method: 'listSecondary',
    tokenId: 1040,
    destName: 'Pulau Komodo & Padar',
    valueEth: '0 MATIC',
    gasFee: '0.00031 MATIC',
    status: 'SUCCESS',
    details: 'Pengalihan resmi dengan harga ≤ harga beli asli (aturan anti-calo tervalidasi)'
  }
];
