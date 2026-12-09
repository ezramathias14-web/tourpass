import { DatabaseSync } from 'node:sqlite';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { DESTINATIONS } from '../src/data/destinations';
import { INITIAL_BLOCKS, INITIAL_TRANSACTIONS, SMART_CONTRACT, TransactionStatus, normalizeTransactionStatus } from '../src/data/blockchain';
import { INITIAL_ANTI_CALO_STATS, INITIAL_REPORTS } from '../src/data/antiCalo';
import { INITIAL_STABLE_BALANCES } from '../src/data/stablecoins';

import { DEMO_NIK, DEMO_WALLET, VISIT_DATES } from '../src/data/demo';
export { DEMO_WALLET, VISIT_DATES };

const DB_PATH = process.env.TOURPASS_DB || path.resolve(process.cwd(), 'data', 'tourpass.db');
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

export const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
db.exec('DROP TABLE IF EXISTS challenges;'); // sisa versi lama: verifikasi kini di frontend

db.exec(`
CREATE TABLE IF NOT EXISTS wallets (
  address TEXT PRIMARY KEY,
  matic REAL NOT NULL,
  idrx REAL NOT NULL,
  usdc REAL NOT NULL,
  usdt REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS quotas (
  dest_id TEXT NOT NULL,
  visit_date TEXT NOT NULL,
  remaining INTEGER NOT NULL,
  PRIMARY KEY (dest_id, visit_date)
);
CREATE TABLE IF NOT EXISTS orders (
  order_id TEXT PRIMARY KEY,
  wallet TEXT NOT NULL,
  dest_id TEXT NOT NULL,
  visit_date TEXT NOT NULL,
  ticket_count INTEGER NOT NULL,
  total_idr INTEGER NOT NULL,
  pay_symbol TEXT NOT NULL,
  pay_amount REAL NOT NULL,
  tx_hash TEXT NOT NULL,
  ip TEXT,
  created_at INTEGER NOT NULL,
  idempotency_key TEXT
);
CREATE TABLE IF NOT EXISTS passes (
  token_id INTEGER PRIMARY KEY,
  order_id TEXT,
  dest_id TEXT NOT NULL,
  visit_date TEXT NOT NULL,
  slot_time TEXT NOT NULL,
  slot_number TEXT NOT NULL,
  price_paid INTEGER NOT NULL,
  status TEXT NOT NULL,
  minted_at TEXT NOT NULL,
  redeemed_at TEXT,
  tx_hash TEXT NOT NULL,
  block_number INTEGER NOT NULL,
  owner_wallet TEXT NOT NULL,
  holder_name TEXT NOT NULL,
  holder_nik TEXT NOT NULL,
  nik_hash TEXT NOT NULL,
  transfer_count INTEGER NOT NULL DEFAULT 0,
  pay_symbol TEXT NOT NULL DEFAULT 'IDRX',
  is_on_chain INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_passes_visit ON passes (nik_hash, dest_id, visit_date);
CREATE TABLE IF NOT EXISTS blocks (
  block_number INTEGER PRIMARY KEY,
  block_hash TEXT NOT NULL,
  parent_hash TEXT NOT NULL,
  timestamp TEXT NOT NULL,
  tx_count INTEGER NOT NULL,
  miner TEXT NOT NULL,
  gas_used TEXT NOT NULL,
  gas_limit TEXT NOT NULL,
  base_fee TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS transactions (
  tx_hash TEXT PRIMARY KEY,
  block_number INTEGER NOT NULL,
  timestamp TEXT NOT NULL,
  from_addr TEXT NOT NULL,
  to_addr TEXT NOT NULL,
  method TEXT NOT NULL,
  token_id INTEGER NOT NULL,
  dest_name TEXT NOT NULL,
  value TEXT NOT NULL,
  gas_fee TEXT NOT NULL,
  status TEXT NOT NULL,
  details TEXT NOT NULL,
  seq INTEGER NOT NULL,
  is_on_chain INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS reports (
  id TEXT PRIMARY KEY,
  platform TEXT NOT NULL,
  contact TEXT NOT NULL,
  dest_name TEXT NOT NULL,
  offered_price INTEGER NOT NULL,
  note TEXT NOT NULL,
  reported_at TEXT NOT NULL,
  status TEXT NOT NULL,
  seq INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS stats (
  key TEXT PRIMARY KEY,
  value INTEGER NOT NULL
);
`);

// Migrasi aman bila file tourpass.db sudah ada dari versi sebelumnya
const ensureColumn = (table: string, column: string, definition: string) => {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition};`);
  }
};
ensureColumn('orders', 'idempotency_key', 'TEXT');
ensureColumn('orders', 'request_fingerprint', 'TEXT');
ensureColumn('passes', 'is_on_chain', 'INTEGER NOT NULL DEFAULT 0');
ensureColumn('transactions', 'is_on_chain', 'INTEGER NOT NULL DEFAULT 0');
// Mode on-chain: token ID di kontrak TourPassNFTV2 & listing jual-ulang resmi
ensureColumn('passes', 'chain_token_id', 'INTEGER');
ensureColumn('passes', 'list_price_idr', 'INTEGER');
ensureColumn('passes', 'list_price_onchain', 'TEXT');
db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_idempotency ON orders (idempotency_key) WHERE idempotency_key IS NOT NULL;');
db.exec('CREATE INDEX IF NOT EXISTS idx_orders_fingerprint ON orders (request_fingerprint, created_at);');

export const NIK_SALT = process.env.NIK_SALT || 'tourpass-demo-salt';
export const hashNik = (nik: string) => crypto.createHash('sha256').update(`${NIK_SALT}:${nik}`).digest('hex');
export const randomHex = (bytes = 32) => '0x' + crypto.randomBytes(bytes).toString('hex');

/**
 * Jalankan fungsi dalam satu transaksi database terisolasi (BEGIN IMMEDIATE).
 * Mencegah kondisi balapan pada permintaan ganda secara bersamaan.
 * Error tak terduga membatalkan semuanya; error validasi yang ditandai `keepChanges`
 * tetap menyimpan catatan penolakan (statistik, transaksi REVERTED) sebelum dilempar.
 */
export const transaction = <T>(fn: () => T): T => {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec((err as { keepChanges?: boolean })?.keepChanges ? 'COMMIT' : 'ROLLBACK');
    throw err;
  }
};

export const bumpStat = (key: string, by = 1) => {
  db.prepare('UPDATE stats SET value = value + ? WHERE key = ?').run(by, key);
};

let txSeq = 0;
export const nextSeq = () => {
  txSeq = Math.max(txSeq + 1, Date.now());
  return txSeq;
};

/** Tambahkan satu blok berisi satu transaksi ke buku besar (simulasi atau on-chain). */
export const appendLedgerTx = (tx: {
  from: string;
  method: string;
  tokenId: number;
  destName: string;
  value: string;
  gasFee: string;
  status: TransactionStatus;
  details: string;
  txHash?: string;
  blockNumber?: number;
  isOnChain?: boolean;
}) => {
  const normalizedStatus = normalizeTransactionStatus(tx.status);
  const last = db.prepare('SELECT block_number, block_hash FROM blocks ORDER BY block_number DESC LIMIT 1').get() as
    | { block_number: number; block_hash: string }
    | undefined;
  const blockNumber = tx.blockNumber ?? (last?.block_number ?? 18492025) + 1;
  const txHash = tx.txHash ?? randomHex();
  const isOnChain = tx.isOnChain ? 1 : 0;
  db.prepare(
    `INSERT OR IGNORE INTO blocks (block_number, block_hash, parent_hash, timestamp, tx_count, miner, gas_used, gas_limit, base_fee)
     VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?)`
  ).run(
    blockNumber,
    randomHex(),
    last?.block_hash ?? '0x0',
    new Date().toISOString(),
    tx.isOnChain ? 'Polygon Amoy Testnet Node' : 'Simulasi Lokal · Validator #04',
    '380,240 (12.6%)',
    '30,000,000',
    '28.2 Gwei'
  );
  db.prepare(
    `INSERT INTO transactions (tx_hash, block_number, timestamp, from_addr, to_addr, method, token_id, dest_name, value, gas_fee, status, details, seq, is_on_chain)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    txHash,
    blockNumber,
    new Date().toISOString(),
    tx.from,
    SMART_CONTRACT.address,
    tx.method,
    tx.tokenId,
    tx.destName,
    tx.value,
    tx.gasFee,
    normalizedStatus,
    tx.details,
    nextSeq(),
    isOnChain
  );
  return { txHash, blockNumber };
};

/** Hapus semua data lalu isi ulang dengan kondisi awal demo. */
export const seedDatabase = () => {
  transaction(() => {
    db.exec('DELETE FROM wallets; DELETE FROM quotas; DELETE FROM orders; DELETE FROM passes; DELETE FROM blocks; DELETE FROM transactions; DELETE FROM reports; DELETE FROM stats;');

    db.prepare('INSERT INTO wallets (address, matic, idrx, usdc, usdt) VALUES (?, ?, ?, ?, ?)').run(
      DEMO_WALLET,
      2.458,
      INITIAL_STABLE_BALANCES.IDRX,
      INITIAL_STABLE_BALANCES.USDC,
      INITIAL_STABLE_BALANCES.USDT
    );

    const insertQuota = db.prepare('INSERT INTO quotas (dest_id, visit_date, remaining) VALUES (?, ?, ?)');
    for (const d of DESTINATIONS) {
      for (const date of VISIT_DATES) insertQuota.run(d.id, date, d.remainingQuota);
    }

    const insertBlock = db.prepare(
      `INSERT INTO blocks (block_number, block_hash, parent_hash, timestamp, tx_count, miner, gas_used, gas_limit, base_fee)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const b of INITIAL_BLOCKS) {
      insertBlock.run(b.blockNumber, b.blockHash, b.parentHash, b.timestamp, b.txCount, b.miner, b.gasUsed, b.gasLimit, b.baseFee);
    }
    const insertTx = db.prepare(
      `INSERT INTO transactions (tx_hash, block_number, timestamp, from_addr, to_addr, method, token_id, dest_name, value, gas_fee, status, details, seq)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    INITIAL_TRANSACTIONS.forEach((t, i) => {
      insertTx.run(t.txHash, t.blockNumber, t.timestamp, t.from, t.to, t.method, t.tokenId, t.destName, t.valueEth, t.gasFee, t.status, t.details, i - 100);
    });

    // Tiket contoh milik dompet demo
    const demoNik = DEMO_NIK;
    db.prepare(
      `INSERT INTO passes (token_id, order_id, dest_id, visit_date, slot_time, slot_number, price_paid, status, minted_at, tx_hash, block_number, owner_wallet, holder_name, holder_nik, nik_hash, transfer_count, pay_symbol)
       VALUES (1042, 'TP-SEED', 'bromo', ?, '03:30', 'Jalur Cemoro Lawang · Pos 01', 150000, 'active', '7 Okt 2026, 14:20 WIB', ?, 18492024, ?, 'Ezra M.', ?, ?, 0, 'IDRX')`
    ).run(VISIT_DATES[0], INITIAL_TRANSACTIONS[0].txHash, DEMO_WALLET, demoNik, hashNik(demoNik));
    db.prepare('UPDATE quotas SET remaining = remaining - 1 WHERE dest_id = ? AND visit_date = ?').run('bromo', VISIT_DATES[0]);

    const insertReport = db.prepare(
      'INSERT INTO reports (id, platform, contact, dest_name, offered_price, note, reported_at, status, seq) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    INITIAL_REPORTS.forEach((r, i) => {
      insertReport.run(r.id, r.platform, r.contact, r.destName, r.offeredPrice, r.note, r.reportedAt, r.status, -i);
    });

    const insertStat = db.prepare('INSERT INTO stats (key, value) VALUES (?, ?)');
    for (const [k, v] of Object.entries(INITIAL_ANTI_CALO_STATS)) insertStat.run(k, v);
  });
};

const isEmpty = (db.prepare('SELECT COUNT(*) AS n FROM wallets').get() as { n: number }).n === 0;
if (isEmpty) seedDatabase();
