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

export type TransactionStatus = 'SUCCESS' | 'REVERTED' | 'PENDING' | 'FAILED';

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
  status: TransactionStatus;
  details: string;
  isOnChain?: boolean;
}

export const normalizeTransactionStatus = (raw: unknown): TransactionStatus => {
  const s = String(raw ?? '').trim().toUpperCase();
  if (s === 'REVERTED' || s === 'REVERT') return 'REVERTED';
  if (s === 'PENDING' || s === 'WAITING') return 'PENDING';
  if (s === 'FAILED' || s === 'FAIL' || s === 'ERROR' || s === 'REJECTED') return 'FAILED';
  if (s === 'SUCCESS' || s === 'CONFIRMED' || s === 'OK') return 'SUCCESS';
  return 'FAILED';
};

export const TX_STATUS_META: Record<
  TransactionStatus,
  {
    label: TransactionStatus;
    labelId: string;
    badgeClass: string;
    chipClass: string;
    noteClass: string;
    noteTitle: string;
  }
> = {
  SUCCESS: {
    label: 'SUCCESS',
    labelId: 'Berhasil',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    chipClass: 'bg-emerald-100 text-emerald-800',
    noteClass: 'bg-emerald-50/70 border-emerald-200 text-emerald-950',
    noteTitle: 'Catatan Transaksi:'
  },
  REVERTED: {
    label: 'REVERTED',
    labelId: 'Ditolak Kontrak (Reverted)',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    chipClass: 'bg-rose-100 text-rose-800',
    noteClass: 'bg-rose-50/80 border-rose-200 text-rose-950',
    noteTitle: 'Alasan Penolakan (REVERT):'
  },
  PENDING: {
    label: 'PENDING',
    labelId: 'Menunggu Konfirmasi',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
    chipClass: 'bg-amber-100 text-amber-800',
    noteClass: 'bg-amber-50/80 border-amber-200 text-amber-950',
    noteTitle: 'Status Antrean Jaringan:'
  },
  FAILED: {
    label: 'FAILED',
    labelId: 'Gagal Eksekusi',
    badgeClass: 'bg-red-100 text-red-800 border-red-300',
    chipClass: 'bg-red-100 text-red-900',
    noteClass: 'bg-red-50/80 border-red-300 text-red-950',
    noteTitle: 'Keterangan Kegagalan:'
  }
};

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
