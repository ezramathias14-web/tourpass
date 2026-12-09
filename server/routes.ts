import express, { Request, Response } from 'express';
import crypto from 'crypto';
import { id as keccakId } from 'ethers';
import { DESTINATIONS } from '../src/data/destinations';
import { SMART_CONTRACT, TransactionStatus, normalizeTransactionStatus } from '../src/data/blockchain';
import { ANTI_CALO_RULES, maskNik, parseTicketCode, validateNik } from '../src/data/antiCalo';
import { FAUCET_AMOUNTS, INITIAL_STABLE_BALANCES, STABLECOINS, StablecoinSymbol, formatToken, idrToToken } from '../src/data/stablecoins';
import { SERVICE_FEE } from '../src/data/demo';
import { DEMO_WALLET, VISIT_DATES, appendLedgerTx, bumpStat, db, hashNik, nextSeq, seedDatabase, transaction } from './db';
import {
  currentQr,
  isQrValid,
  issueWalletChallenge,
  issueWalletSessionToken,
  normalizeEvmAddress,
  orderLimiter,
  ORDER_LIMIT_PER_MINUTE,
  verifyWalletChallengeSignature,
  verifyWalletSessionHeader
} from './security';

export const api = express.Router();

const COIN_COLUMN: Record<StablecoinSymbol, 'idrx' | 'usdc' | 'usdt'> = { IDRX: 'idrx', USDC: 'usdc', USDT: 'usdt' };
const CANONICAL_DEMO_WALLET = normalizeEvmAddress(DEMO_WALLET) || DEMO_WALLET;
const DEFAULT_AMOY_RPC_URL = 'https://rpc-amoy.polygon.technology';
/** Dibaca saat dipakai agar nilai dari .env (dotenv) ikut terbaca. */
const amoyRpcUrl = () => process.env.TOURPASS_RPC_URL || DEFAULT_AMOY_RPC_URL;
const PASS_MINTED_TOPIC = keccakId('PassMinted(uint256,address,bytes32,uint256)');

/**
 * Konfigurasi mode on-chain dibaca saat dipakai (bukan saat modul dimuat), karena
 * dotenv.config() di server.ts berjalan setelah import modul ini.
 */
const onchainPassAddress = (): string | null => {
  const mode = process.env.TOURPASS_MODE || process.env.VITE_TOURPASS_MODE;
  if (mode !== 'onchain') return null;
  return normalizeEvmAddress(process.env.TOURPASS_CONTRACT_ADDRESS || process.env.VITE_TOURPASS_CONTRACT_ADDRESS) || null;
};

class ApiError extends Error {
  readonly keepChanges = true; // penolakan tetap dicatat (lihat transaction() di db.ts)
  constructor(public status: number, public code: string, message: string, public extra: Record<string, unknown> = {}) {
    super(message);
  }
}

/** Bungkus handler sinkron/asinkron agar ApiError otomatis jadi respons JSON. */
const handle = (fn: (req: Request, res: Response) => unknown | Promise<unknown>) => async (req: Request, res: Response) => {
  try {
    const result = await fn(req, res);
    if (!res.headersSent) res.json(result);
  } catch (err) {
    if (err instanceof ApiError) {
      res.status(err.status).json({ error: err.message, code: err.code, ...err.extra });
    } else {
      console.error(err);
      res.status(500).json({ error: 'Terjadi kesalahan server', code: 'INTERNAL' });
    }
  }
};

const clientIp = (req: Request) => (req.headers['x-forwarded-for'] as string)?.split(',')[0].trim() || req.socket.remoteAddress || 'unknown';

const ago = (iso: string) => {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return iso; // data awal yang sudah berupa teks
  const s = Math.max(0, Math.round((Date.now() - t) / 1000));
  if (s < 5) return 'Baru saja';
  if (s < 60) return `${s} dtk lalu`;
  if (s < 3600) return `${Math.floor(s / 60)} mnt lalu`;
  return `${Math.floor(s / 3600)} jam lalu`;
};

const nowWib = () =>
  new Date().toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' }) + ' WIB';

// ---------- Mapper baris DB -> bentuk data frontend ----------
type PassRow = {
  token_id: number; dest_id: string; visit_date: string; slot_time: string; slot_number: string; price_paid: number;
  status: string; minted_at: string; redeemed_at: string | null; tx_hash: string; block_number: number; owner_wallet: string;
  holder_name: string; holder_nik: string; nik_hash: string; transfer_count: number; pay_symbol: string; is_on_chain: number;
};

const toPass = (r: PassRow, revealNik: boolean) => ({
  tokenId: r.token_id,
  destId: r.dest_id,
  visitDate: r.visit_date,
  slotTime: r.slot_time,
  slotNumber: r.slot_number,
  pricePaid: r.price_paid,
  status: r.status,
  mintedAt: r.minted_at,
  redeemedAt: r.redeemed_at,
  txHash: r.tx_hash,
  blockNumber: r.block_number,
  contractAddress: SMART_CONTRACT.address,
  tokenStandard: 'ERC-721',
  network: 'Polygon Amoy',
  ownerWallet: r.owner_wallet,
  ipfsMetadataUri: `ipfs://bafybeigx47${r.dest_id}${r.token_id}/metadata.json`,
  listPrice: null,
  securityHash: currentQr(r.token_id).code,
  holderName: r.holder_name,
  holderNik: revealNik ? r.holder_nik : maskNik(r.holder_nik),
  refreshedAt: Date.now(),
  transferCount: r.transfer_count,
  paySymbol: r.pay_symbol,
  isOnChain: Boolean(r.is_on_chain)
});

const getPass = (tokenId: number) => db.prepare('SELECT * FROM passes WHERE token_id = ?').get(tokenId) as PassRow | undefined;

const getWallet = (rawAddress: string) => {
  const address = normalizeEvmAddress(rawAddress);
  if (!address) throw new ApiError(400, 'BAD_WALLET', 'Format alamat dompet tidak valid');
  let w = db.prepare('SELECT * FROM wallets WHERE LOWER(address) = LOWER(?)').get(address) as
    | { address: string; matic: number; idrx: number; usdc: number; usdt: number }
    | undefined;
  if (!w) {
    db.prepare('INSERT OR IGNORE INTO wallets (address, matic, idrx, usdc, usdt) VALUES (?, ?, ?, ?, ?)').run(
      address,
      0,
      INITIAL_STABLE_BALANCES.IDRX,
      INITIAL_STABLE_BALANCES.USDC,
      INITIAL_STABLE_BALANCES.USDT
    );
    w = db.prepare('SELECT * FROM wallets WHERE LOWER(address) = LOWER(?)').get(address) as
      | { address: string; matic: number; idrx: number; usdc: number; usdt: number }
      | undefined;
  }
  if (!w) throw new ApiError(404, 'WALLET_NOT_FOUND', 'Dompet tidak terdaftar');
  return w;
};

/** Verifikasi sesi Bearer dompet agar pengirim tidak bisa memalsukan req.body.wallet. */
const requireVerifiedWallet = (req: Request, rawClaimedWallet: unknown) => {
  const claimedWallet = normalizeEvmAddress(rawClaimedWallet);
  if (!claimedWallet) {
    throw new ApiError(400, 'BAD_WALLET', 'Alamat dompet wajib berupa alamat EVM yang valid.');
  }
  const session = verifyWalletSessionHeader(req.headers.authorization);
  if (!session) {
    throw new ApiError(
      401,
      'WALLET_AUTH_REQUIRED',
      'Identitas dompet belum terverifikasi. Hubungkan & tanda tangani verifikasi dompet terlebih dahulu.'
    );
  }
  if (session.wallet.toLowerCase() !== claimedWallet.toLowerCase()) {
    throw new ApiError(403, 'WALLET_MISMATCH', 'Alamat dompet pada permintaan tidak sesuai dengan sesi dompet terverifikasi.');
  }
  return { wallet: session.wallet, mode: session.mode };
};

const verifyOnChainTxViaRpc = async (
  txHash: string
): Promise<{ verified: boolean; status: TransactionStatus; blockNumber?: number }> => {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 4500);
  try {
    const res = await fetch(amoyRpcUrl(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_getTransactionByHash', params: [txHash] }),
      signal: ctrl.signal
    });
    if (!res.ok) return { verified: false, status: 'FAILED' };
    const data = (await res.json()) as { result?: { blockNumber?: string | null } | null };
    if (!data.result) return { verified: false, status: 'FAILED' };
    if (!data.result.blockNumber) return { verified: true, status: 'PENDING' };

    const recRes = await fetch(amoyRpcUrl(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'eth_getTransactionReceipt', params: [txHash] }),
      signal: ctrl.signal
    });
    const recData = (await recRes.json()) as { result?: { status?: string; blockNumber?: string } | null };
    const blockNumber = Number.parseInt(data.result.blockNumber, 16);
    if (recData.result?.status === '0x0') return { verified: true, status: 'REVERTED', blockNumber };
    return { verified: true, status: 'SUCCESS', blockNumber };
  } catch {
    return { verified: false, status: 'FAILED' };
  } finally {
    clearTimeout(timer);
  }
};

const amoyRpc = async <T>(method: string, params: unknown[]): Promise<T | null> => {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 6000);
  try {
    const res = await fetch(amoyRpcUrl(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: Date.now(), method, params }),
      signal: ctrl.signal
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as { result?: T | null; error?: { message?: string } };
    if (data.error) throw new Error(data.error.message || 'RPC error');
    return data.result ?? null;
  } finally {
    clearTimeout(timer);
  }
};

type MintReceipt = {
  status?: string;
  blockNumber?: string;
  from?: string;
  to?: string | null;
  logs?: { address: string; topics: string[] }[];
};

/**
 * Verifikasi pesanan on-chain langsung dari receipt Polygon Amoy:
 * transaksi sukses, dikirim oleh dompet pembeli ke kontrak TourPass, dan memuat
 * tepat `expectedCount` event PassMinted. Hash yang tidak lolos tidak dicatat sebagai on-chain.
 */
const verifyMintReceipt = async (txHash: string, buyer: string, contract: string, expectedCount: number) => {
  let receipt: MintReceipt | null = null;
  for (let attempt = 0; attempt < 4 && !receipt; attempt++) {
    if (attempt > 0) await new Promise((r) => setTimeout(r, 1500));
    try {
      receipt = await amoyRpc<MintReceipt>('eth_getTransactionReceipt', [txHash]);
    } catch {
      receipt = null;
    }
  }
  if (!receipt) {
    throw new ApiError(502, 'RPC_ERROR', `Receipt transaksi ${txHash} belum dapat dibaca dari RPC Polygon Amoy. Coba lagi sebentar.`);
  }
  if (receipt.status !== '0x1') throw new ApiError(400, 'TX_REVERTED', 'Transaksi mint REVERTED di Polygon Amoy.');
  if ((receipt.to || '').toLowerCase() !== contract.toLowerCase()) {
    throw new ApiError(400, 'TX_WRONG_CONTRACT', 'Transaksi tidak ditujukan ke kontrak TourPass yang dikonfigurasi.');
  }
  if ((receipt.from || '').toLowerCase() !== buyer.toLowerCase()) {
    throw new ApiError(403, 'TX_WRONG_SENDER', 'Transaksi tidak dikirim oleh dompet yang sedang login.');
  }
  const chainTokenIds = (receipt.logs || [])
    .filter((l) => l.address.toLowerCase() === contract.toLowerCase() && l.topics[0]?.toLowerCase() === PASS_MINTED_TOPIC)
    .map((l) => Number(BigInt(l.topics[1])));
  if (chainTokenIds.length !== expectedCount) {
    throw new ApiError(400, 'TX_MISMATCH', `Transaksi mencetak ${chainTokenIds.length} tiket, sedangkan pesanan berisi ${expectedCount} pengunjung.`);
  }
  return { chainTokenIds, blockNumber: Number.parseInt(receipt.blockNumber || '0x0', 16) };
};

const getStats = () => {
  const rows = db.prepare('SELECT key, value FROM stats').all() as { key: string; value: number }[];
  return Object.fromEntries(rows.map((r) => [r.key, r.value]));
};

const findDestination = (destId: string) => {
  const dest = DESTINATIONS.find((d) => d.id === destId);
  if (!dest) throw new ApiError(404, 'DEST_NOT_FOUND', 'Destinasi tidak ditemukan');
  return dest;
};

type GuestInput = { name: string; nik: string };

const parseGuests = (raw: unknown): GuestInput[] => {
  if (!Array.isArray(raw) || raw.length === 0) throw new ApiError(400, 'BAD_REQUEST', 'Data pengunjung wajib diisi');
  return raw.map((g) => ({ name: String(g?.name ?? '').trim(), nik: String(g?.nik ?? '').trim() }));
};

const STAT_KEY: Record<string, string> = {
  bot: 'botsBlocked',
  nik: 'nikRejected',
  overprice: 'overpriceReverted',
  fake: 'fakeTicketsRejected'
};

// =====================================================================
// Endpoint Autentikasi & Verifikasi Dompet
// =====================================================================

api.post('/auth/wallet/challenge', handle((req) => {
  const challenge = issueWalletChallenge(req.body?.address);
  if (!challenge) {
    throw new ApiError(400, 'BAD_WALLET', 'Format alamat dompet EVM tidak valid.');
  }
  return challenge;
}));

api.post('/auth/wallet/verify', handle((req) => {
  const res = verifyWalletChallengeSignature({
    address: req.body?.address,
    nonce: req.body?.nonce,
    signature: req.body?.signature
  });
  if (!res.ok) {
    throw new ApiError(401, res.code, res.error);
  }
  getWallet(res.session.address);
  return res.session;
}));

api.post('/auth/demo-session', handle((req) => {
  const address = normalizeEvmAddress(req.body?.address || CANONICAL_DEMO_WALLET);
  if (!address || address.toLowerCase() !== CANONICAL_DEMO_WALLET.toLowerCase()) {
    throw new ApiError(403, 'DEMO_WALLET_ONLY', 'Alamat dompet non-demo wajib melalui verifikasi tanda tangan kriptografis.');
  }
  getWallet(address);
  return issueWalletSessionToken(address, 'demo');
}));

// =====================================================================
// Endpoint Aplikasi
// =====================================================================

api.get('/health', handle(() => ({ status: 'ok', timestamp: new Date().toISOString() })));

/** Semua data yang dibutuhkan UI dalam satu panggilan. */
api.get('/state', handle((req) => {
  const wallet = normalizeEvmAddress(String(req.query.wallet || CANONICAL_DEMO_WALLET)) || CANONICAL_DEMO_WALLET;
  const w = getWallet(wallet);
  const passes = (db.prepare('SELECT * FROM passes WHERE LOWER(owner_wallet) = LOWER(?) ORDER BY token_id DESC').all(w.address) as PassRow[]).map((p) =>
    toPass(p, true)
  );
  const quotas = db.prepare('SELECT dest_id, visit_date, remaining FROM quotas').all() as { dest_id: string; visit_date: string; remaining: number }[];
  const blocks = (db.prepare('SELECT * FROM blocks ORDER BY block_number DESC LIMIT 12').all() as any[]).map((b) => ({
    blockNumber: b.block_number, blockHash: b.block_hash, parentHash: b.parent_hash, timestamp: ago(b.timestamp),
    txCount: b.tx_count, miner: b.miner, gasUsed: b.gas_used, gasLimit: b.gas_limit, baseFee: b.base_fee
  }));
  const transactions = (db.prepare('SELECT * FROM transactions ORDER BY seq DESC LIMIT 50').all() as any[]).map((t) => ({
    txHash: t.tx_hash, blockNumber: t.block_number, timestamp: ago(t.timestamp), from: t.from_addr, to: t.to_addr,
    method: t.method, tokenId: t.token_id, destName: t.dest_name, valueEth: t.value, gasFee: t.gas_fee,
    status: normalizeTransactionStatus(t.status),
    details: t.details,
    isOnChain: Boolean(t.is_on_chain)
  }));
  const reports = (db.prepare('SELECT * FROM reports ORDER BY seq DESC').all() as any[]).map((r) => ({
    id: r.id, platform: r.platform, contact: r.contact, destName: r.dest_name, offeredPrice: r.offered_price,
    note: r.note, reportedAt: ago(r.reported_at), status: r.status
  }));
  return {
    wallet: { address: w.address, matic: w.matic, balances: { IDRX: w.idrx, USDC: w.usdc, USDT: w.usdt } },
    passes,
    quotas,
    blocks,
    transactions,
    reports,
    stats: getStats()
  };
}));

// ---------- Checkout ----------

/** Frontend melaporkan penolakan form agar tercatat di statistik Pusat Anti-Calo. */
api.post('/rejections', handle((req) => {
  const { kind, tokenId, detail, status: rawStatus } = req.body ?? {};
  const key = STAT_KEY[String(kind)];
  if (!key) throw new ApiError(400, 'BAD_KIND', 'Jenis penolakan tidak dikenal');
  const count = Math.min(1000, Math.max(1, Math.round(Number(req.body?.count) || 1)));
  const txStatus = rawStatus ? normalizeTransactionStatus(rawStatus) : 'REVERTED';
  return transaction(() => {
    bumpStat(key, count);
    // Percobaan mark-up dicatat sebagai transaksi REVERTED / FAILED di buku besar
    const pass = kind === 'overprice' && tokenId ? getPass(Number(tokenId)) : undefined;
    if (pass) {
      appendLedgerTx({
        from: pass.owner_wallet, method: 'transferName', tokenId: pass.token_id, destName: findDestination(pass.dest_id).name,
        value: '0 IDRX', gasFee: '0.00021 MATIC', status: txStatus,
        details: `REVERT "AntiCalo": ${String(detail || 'pengalihan melanggar aturan anti-calo').slice(0, 160)}`
      });
    }
    return { ok: true, stats: getStats() };
  });
}));

/** Simpan pesanan dengan validasi penuh di server (verifikasi dompet, idempotency, batas tiket, validasi NIK & 1 NIK = 1 tiket). */
api.post('/orders', handle(async (req) => {
  const ip = clientIp(req);
  if (!orderLimiter.take(ip)) {
    bumpStat('botsBlocked');
    throw new ApiError(429, 'RATE_LIMITED', `Terlalu banyak pemesanan dari perangkat ini (maks. ${ORDER_LIMIT_PER_MINUTE}/menit).`);
  }

  const { wallet = CANONICAL_DEMO_WALLET, destId, visitDate, slotTime, paySymbol, idempotencyKey, onChainTxHash, onChainBlockNumber } = req.body ?? {};
  const { wallet: verifiedWallet, mode: walletMode } = requireVerifiedWallet(req, wallet);

  const dest = findDestination(destId);
  if (!VISIT_DATES.includes(visitDate)) throw new ApiError(400, 'BAD_DATE', 'Tanggal kunjungan tidak tersedia');
  if (!dest.slots.some((s) => s.time === slotTime)) throw new ApiError(400, 'BAD_SLOT', 'Sesi masuk tidak tersedia');
  const coin = STABLECOINS.find((c) => c.symbol === paySymbol);
  if (!coin) throw new ApiError(400, 'BAD_TOKEN', 'Stablecoin tidak didukung');
  const guests = parseGuests(req.body?.guests);

  if (guests.length > ANTI_CALO_RULES.maxTicketsPerOrder) {
    bumpStat('botsBlocked');
    throw new ApiError(400, 'TOO_MANY_TICKETS', `Maksimal ${ANTI_CALO_RULES.maxTicketsPerOrder} tiket per transaksi`);
  }

  const seenNiks = new Set<string>();
  for (const g of guests) {
    if (g.name.length === 0) {
      throw new ApiError(400, 'INVALID_GUESTS', 'Nama lengkap sesuai KTP wajib diisi');
    }
    if (g.name.length < 3) {
      throw new ApiError(400, 'INVALID_GUESTS', 'Nama lengkap sesuai KTP terlalu pendek (minimal 3 karakter)');
    }
    const nikErr = validateNik(g.nik);
    if (nikErr) {
      bumpStat('nikRejected');
      throw new ApiError(400, 'INVALID_GUESTS', nikErr);
    }
    if (seenNiks.has(g.nik)) {
      bumpStat('nikRejected');
      throw new ApiError(409, 'DUPLICATE_NIK', 'NIK tidak boleh dipakai dua kali dalam satu pesanan');
    }
    seenNiks.add(g.nik);
  }

  const cleanIdempotencyKey = typeof idempotencyKey === 'string' && idempotencyKey.trim() ? idempotencyKey.trim().slice(0, 128) : null;
  const candidateHash = typeof onChainTxHash === 'string' && /^0x[a-fA-F0-9]{64}$/.test(onChainTxHash.trim()) ? onChainTxHash.trim() : null;
  let verifiedOnChainHash: string | null = null;
  let verifiedBlockNum = Number.isInteger(Number(onChainBlockNumber)) && Number(onChainBlockNumber) > 0 ? Number(onChainBlockNumber) : undefined;
  let ledgerStatus: TransactionStatus = 'SUCCESS';
  let chainTokenIds: number[] = [];
  const contractAddress = onchainPassAddress();

  if (candidateHash && contractAddress) {
    if (walletMode !== 'signature') {
      throw new ApiError(403, 'WALLET_AUTH_REQUIRED', 'Pesanan on-chain memerlukan dompet MetaMask yang terverifikasi tanda tangan.');
    }
    const alreadyUsed = db.prepare('SELECT token_id FROM passes WHERE LOWER(tx_hash) = LOWER(?) LIMIT 1').get(candidateHash);
    if (alreadyUsed) throw new ApiError(409, 'DUPLICATE_ORDER', 'Hash transaksi ini sudah dipakai untuk pesanan lain.');
    const check = await verifyMintReceipt(candidateHash, verifiedWallet, contractAddress, guests.length);
    verifiedOnChainHash = candidateHash;
    verifiedBlockNum = check.blockNumber;
    chainTokenIds = check.chainTokenIds;
  } else if (candidateHash && walletMode === 'signature') {
    const rpcCheck = await verifyOnChainTxViaRpc(candidateHash);
    if (rpcCheck.verified) {
      if (rpcCheck.status === 'REVERTED') {
        throw new ApiError(400, 'TX_REVERTED', 'Transaksi blockchain ditolak (REVERTED) di Polygon Amoy.');
      }
      verifiedOnChainHash = candidateHash;
      verifiedBlockNum = rpcCheck.blockNumber ?? verifiedBlockNum;
      ledgerStatus = rpcCheck.status;
    }
  }
  const isOnChain = Boolean(verifiedOnChainHash);
  const fingerprint = hashNik([verifiedWallet.toLowerCase(), dest.id, visitDate, slotTime, ...guests.map((g) => g.nik)].join('|'));

  return transaction(() => {
    if (cleanIdempotencyKey) {
      const existingOrder = db.prepare('SELECT order_id FROM orders WHERE idempotency_key = ? LIMIT 1').get(cleanIdempotencyKey) as
        | { order_id: string }
        | undefined;
      if (existingOrder) {
        bumpStat('botsBlocked');
        throw new ApiError(409, 'DUPLICATE_ORDER', 'Pesanan ganda ditolak: transaksi ini sedang atau sudah diproses sebelumnya.');
      }
    }

    const recentBurst = db
      .prepare('SELECT order_id FROM orders WHERE request_fingerprint = ? AND created_at > ? LIMIT 1')
      .get(fingerprint, Date.now() - 5000) as { order_id: string } | undefined;
    if (recentBurst) {
      bumpStat('botsBlocked');
      throw new ApiError(409, 'DUPLICATE_ORDER', 'Permintaan ganda beruntun ditolak. Tunggu beberapa detik sebelum memesan lagi.');
    }

    const checkExistingPass = db.prepare(
      "SELECT token_id FROM passes WHERE nik_hash = ? AND dest_id = ? AND visit_date = ? AND status != 'redeemed' LIMIT 1"
    );
    for (const g of guests) {
      const existingPass = checkExistingPass.get(hashNik(g.nik), dest.id, visitDate) as { token_id: number } | undefined;
      if (existingPass) {
        bumpStat('nikRejected');
        throw new ApiError(
          409,
          'DUPLICATE_NIK',
          `Pesanan ditolak: NIK ini sudah memegang tiket aktif (#${existingPass.token_id}) untuk ${dest.shortName} pada ${visitDate}.`
        );
      }
    }

    const quota = db.prepare('SELECT remaining FROM quotas WHERE dest_id = ? AND visit_date = ?').get(dest.id, visitDate) as { remaining: number };
    if (!quota || quota.remaining < guests.length) throw new ApiError(409, 'SOLD_OUT', 'Kuota untuk tanggal ini tidak mencukupi');

    // Harga dihitung server, bukan dari browser
    const totalIdr = dest.basePrice * guests.length + SERVICE_FEE;
    const tokenAmount = idrToToken(totalIdr, coin);
    const w = getWallet(verifiedWallet);
    const column = COIN_COLUMN[coin.symbol];
    // Pesanan on-chain sudah dibayar mUSDC di Polygon Amoy: saldo simulasi tidak dipotong lagi.
    if (!chainTokenIds.length) {
      if (w[column] < tokenAmount) {
        throw new ApiError(402, 'INSUFFICIENT_BALANCE', `Saldo ${coin.symbol} tidak cukup. Butuh ${formatToken(tokenAmount, coin.symbol)}, saldo ${formatToken(w[column], coin.symbol)}.`);
      }
      // Saldo dipotong tepat 1 kali
      db.prepare(`UPDATE wallets SET ${column} = ROUND(${column} - ?, 2) WHERE LOWER(address) = LOWER(?)`).run(tokenAmount, w.address);
    }
    db.prepare('UPDATE quotas SET remaining = remaining - ? WHERE dest_id = ? AND visit_date = ?').run(guests.length, dest.id, visitDate);

    const orderId = 'TP-' + new Date().toISOString().slice(0, 10).replace(/-/g, '') + '-' + crypto.randomInt(1000, 9999);
    const maxRow = db.prepare('SELECT MAX(token_id) AS m FROM passes').get() as { m: number | null };
    let nextTokenId = Math.max(maxRow.m ?? 1042, 1042) + 1;
    const perPass = Math.round((tokenAmount / guests.length) * 100) / 100;
    const insertPass = db.prepare(
      `INSERT INTO passes (token_id, order_id, dest_id, visit_date, slot_time, slot_number, price_paid, status, minted_at, tx_hash, block_number, owner_wallet, holder_name, holder_nik, nik_hash, transfer_count, pay_symbol, is_on_chain)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`
    );

    const tokenIds: number[] = [];
    let lastTx = '';
    guests.forEach((g, i) => {
      const tokenId = nextTokenId++;
      const { txHash, blockNumber } = appendLedgerTx({
        from: w.address,
        method: 'mintPass',
        tokenId,
        destName: dest.name,
        value: `${formatToken(perPass, coin.symbol)} (~Rp ${dest.basePrice.toLocaleString('id-ID')})`,
        gasFee: isOnChain ? 'Dibayar Wallet (Polygon Amoy)' : '0 (Simulasi Paymaster)',
        status: ledgerStatus,
        txHash: i === 0 && verifiedOnChainHash ? verifiedOnChainHash : undefined,
        blockNumber: verifiedBlockNum,
        isOnChain,
        details: isOnChain
          ? `Cetak Pass ERC-721 #${tokenId}${chainTokenIds[i] ? ` (token on-chain #${chainTokenIds[i]})` : ''} untuk ${g.name} (${dest.shortName}), tercatat on-chain di Polygon Amoy (${ledgerStatus}).`
          : `Cetak Pass #${tokenId} untuk ${g.name} (${dest.shortName}), dibayar ${coin.symbol} (dicatat di buku besar simulasi lokal).`
      });
      const slotNumber = (dest.id === 'bromo' ? 'Pos Cemoro Lawang · Jalur ' : 'Pintu Masuk · Sesi ') + String.fromCharCode(65 + i) + ` NO.${10 + i}`;
      insertPass.run(tokenId, orderId, dest.id, visitDate, slotTime, slotNumber, dest.basePrice, nowWib(), txHash, blockNumber, w.address, g.name, g.nik, hashNik(g.nik), coin.symbol, isOnChain ? 1 : 0);
      tokenIds.push(tokenId);
      lastTx = txHash;
    });

    db.prepare(
      'INSERT INTO orders (order_id, wallet, dest_id, visit_date, ticket_count, total_idr, pay_symbol, pay_amount, tx_hash, ip, created_at, idempotency_key, request_fingerprint) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(orderId, w.address, dest.id, visitDate, guests.length, totalIdr, coin.symbol, tokenAmount, lastTx, ip, Date.now(), cleanIdempotencyKey, fingerprint);

    return { orderId, tokenIds, txHash: verifiedOnChainHash ?? lastTx, totalIdr, tokenAmount, paySymbol: coin.symbol, isOnChain, chainTokenIds };
  });
}));

/**
 * Komitmen identitas untuk mintPasses on-chain. NIK di-hash dengan salt rahasia server
 * (NIK_SALT) sehingga deterministik per orang (kontrak bisa menolak NIK ganda per sesi)
 * tetapi NIK asli tidak pernah tersimpan di blockchain.
 */
api.post('/onchain/identity-commitments', handle((req) => {
  requireVerifiedWallet(req, req.body?.wallet);
  const niks: string[] = Array.isArray(req.body?.niks) ? req.body.niks.map((n: unknown) => String(n ?? '').trim()) : [];
  if (niks.length < 1 || niks.length > ANTI_CALO_RULES.maxTicketsPerOrder) {
    throw new ApiError(400, 'BAD_REQUEST', `Kirim 1–${ANTI_CALO_RULES.maxTicketsPerOrder} NIK`);
  }
  const commitments = niks.map((nik) => {
    const nikErr = validateNik(nik);
    if (nikErr) throw new ApiError(400, 'INVALID_GUESTS', nikErr);
    return '0x' + hashNik(`onchain-v2:${nik}`);
  });
  return { commitments };
}));

// ---------- Tiket ----------

api.get('/passes/:id/qr', handle((req) => {
  const pass = getPass(Number(req.params.id));
  if (!pass) throw new ApiError(404, 'NOT_FOUND', 'Tiket tidak ditemukan');
  return currentQr(pass.token_id);
}));

api.post('/passes/:id/transfer', handle((req) => {
  const tokenId = Number(req.params.id);
  const { wallet = CANONICAL_DEMO_WALLET, name, nik } = req.body ?? {};
  const { wallet: verifiedWallet } = requireVerifiedWallet(req, wallet);

  const rawPriceInput = req.body?.price;
  const parsedPrice = rawPriceInput === undefined || rawPriceInput === null || rawPriceInput === '' ? 0 : Number(rawPriceInput);
  const cleanName = String(name ?? '').trim();
  const cleanNik = String(nik ?? '').trim();

  return transaction(() => {
    const pass = getPass(tokenId);
    if (!pass) throw new ApiError(404, 'NOT_FOUND', 'Tiket tidak ditemukan');
    if (pass.owner_wallet.toLowerCase() !== verifiedWallet.toLowerCase()) {
      throw new ApiError(403, 'NOT_OWNER', 'Bukan pemilik tiket yang terverifikasi');
    }
    if (pass.status === 'redeemed') throw new ApiError(409, 'REDEEMED', 'Tiket sudah dipakai');
    const dest = findDestination(pass.dest_id);

    if (pass.transfer_count >= ANTI_CALO_RULES.maxTransfersPerTicket) {
      bumpStat('overpriceReverted');
      appendLedgerTx({
        from: verifiedWallet, method: 'transferName', tokenId, destName: dest.name, value: '0 IDRX',
        gasFee: '0 (Simulasi Paymaster)', status: 'REVERTED',
        details: `REVERT "AntiCalo": batas pengalihan nama ${ANTI_CALO_RULES.maxTransfersPerTicket}x untuk token #${tokenId} telah tercapai.`
      });
      throw new ApiError(409, 'TRANSFER_LIMIT', `Tiket hanya boleh dialihkan ${ANTI_CALO_RULES.maxTransfersPerTicket} kali`);
    }

    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      bumpStat('overpriceReverted');
      appendLedgerTx({
        from: verifiedWallet, method: 'transferName', tokenId, destName: dest.name, value: '0 IDRX',
        gasFee: '0 (Simulasi Paymaster)', status: 'REVERTED',
        details: `REVERT "AntiCalo": harga pengalihan tidak valid (${String(rawPriceInput)}) dan tidak boleh negatif.`
      });
      throw new ApiError(400, 'BAD_PRICE', 'Harga pengalihan tidak valid dan tidak boleh negatif.');
    }

    const price = Math.round(parsedPrice);
    const maxPrice = Math.round(pass.price_paid * (1 + ANTI_CALO_RULES.maxResaleMarkupPercent / 100));
    if (price > maxPrice) {
      bumpStat('overpriceReverted');
      appendLedgerTx({
        from: verifiedWallet, method: 'transferName', tokenId, destName: dest.name, value: formatToken(price, 'IDRX'),
        gasFee: '0 (Simulasi Paymaster)', status: 'REVERTED',
        details: `REVERT "AntiCalo": harga pengalihan Rp ${price.toLocaleString('id-ID')} melebihi harga beli asli Rp ${maxPrice.toLocaleString('id-ID')}.`
      });
      throw new ApiError(403, 'OVERPRICE', `DITOLAK: harga Rp ${price.toLocaleString('id-ID')} melebihi harga beli asli (Rp ${maxPrice.toLocaleString('id-ID')}).`);
    }
    if (cleanName.length === 0) {
      throw new ApiError(400, 'BAD_NAME', 'Nama lengkap penerima sesuai KTP wajib diisi');
    }
    if (cleanName.length < 3) {
      throw new ApiError(400, 'BAD_NAME', 'Nama lengkap penerima terlalu pendek (minimal 3 karakter)');
    }
    const nikErr = validateNik(cleanNik);
    if (nikErr) {
      bumpStat('nikRejected');
      throw new ApiError(400, 'INVALID_NIK', nikErr);
    }
    const newNikHash = hashNik(cleanNik);
    if (newNikHash === pass.nik_hash) {
      throw new ApiError(409, 'SAME_NIK', 'NIK penerima sama dengan pemegang tiket saat ini');
    }
    const duplicate = db.prepare(
      "SELECT token_id FROM passes WHERE nik_hash = ? AND dest_id = ? AND visit_date = ? AND status != 'redeemed' AND token_id != ? LIMIT 1"
    ).get(newNikHash, pass.dest_id, pass.visit_date, tokenId) as { token_id: number } | undefined;
    if (duplicate) {
      bumpStat('nikRejected');
      throw new ApiError(409, 'DUPLICATE_NIK', 'NIK penerima sudah memegang tiket aktif untuk destinasi & tanggal yang sama.');
    }

    appendLedgerTx({
      from: verifiedWallet, method: 'transferName', tokenId, destName: dest.name, value: formatToken(price, 'IDRX'),
      gasFee: '0 (Simulasi Paymaster)', status: 'SUCCESS',
      details: `Pengalihan nama resmi token #${tokenId} ke ${cleanName} seharga Rp ${price.toLocaleString('id-ID')} (≤ harga beli asli, pengalihan ${pass.transfer_count + 1}/${ANTI_CALO_RULES.maxTransfersPerTicket}).`
    });
    db.prepare('UPDATE passes SET holder_name = ?, holder_nik = ?, nik_hash = ?, transfer_count = transfer_count + 1 WHERE token_id = ?').run(
      cleanName, cleanNik, newNikHash, tokenId
    );
    return { ok: true };
  });
}));

/** Cek keaslian tiket untuk publik: NIK selalu disamarkan. */
api.get('/verify/:code', handle((req) => {
  const tokenId = parseTicketCode(req.params.code);
  const pass = tokenId !== null ? getPass(tokenId) : undefined;
  if (!pass) return { found: false };
  return { found: true, pass: toPass(pass, false) };
}));

// ---------- Gerbang ----------

api.post('/gate/scan', handle((req) => {
  const { tokenId, code, ktpNik } = req.body ?? {};
  return transaction(() => {
    const pass = getPass(Number(tokenId));
    if (!pass) {
      bumpStat('fakeTicketsRejected');
      return { status: 'not_found' };
    }
    const dest = findDestination(pass.dest_id);
    const view = toPass(pass, false);
    if (pass.status === 'redeemed') {
      bumpStat('fakeTicketsRejected');
      return { status: 'replay', pass: view };
    }
    if (!isQrValid(pass.token_id, String(code ?? ''))) {
      bumpStat('fakeTicketsRejected');
      return { status: 'stale', pass: view };
    }
    if (hashNik(String(ktpNik ?? '').trim()) !== pass.nik_hash) {
      bumpStat('fakeTicketsRejected');
      return { status: 'mismatch', pass: view, ktpNikMasked: maskNik(String(ktpNik ?? '')) };
    }
    const redeemedAt = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' }) + ' WIB';
    const { txHash, blockNumber } = appendLedgerTx({
      from: SMART_CONTRACT.treasuryAddress, method: 'redeemTicket', tokenId: pass.token_id, destName: dest.name,
      value: '0 IDRX', gasFee: '0.00031 MATIC', status: 'SUCCESS',
      details: `Petugas loket memvalidasi e-tiket #${pass.token_id} (${dest.shortName}). KTP cocok, state isRedeemed diubah ke true.`
    });
    db.prepare("UPDATE passes SET status = 'redeemed', redeemed_at = ? WHERE token_id = ?").run(redeemedAt, pass.token_id);
    return { status: 'valid', pass: toPass(getPass(pass.token_id)!, false), txHash, blockNumber };
  });
}));

// ---------- Laporan ----------

api.post('/reports', handle((req) => {
  const { platform, contact, destName, note } = req.body ?? {};
  const count = (db.prepare('SELECT COUNT(*) AS n FROM reports').get() as { n: number }).n;
  const id = 'LPR-' + String(200 + count).padStart(4, '0');
  db.prepare('INSERT INTO reports (id, platform, contact, dest_name, offered_price, note, reported_at, status, seq) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
    id, String(platform || 'Lainnya'), String(contact).trim().slice(0, 80), String(destName || '-'),
    Math.max(0, Math.round(Number(req.body?.offeredPrice) || 0)), String(note || 'Tanpa keterangan tambahan.').slice(0, 280),
    new Date().toISOString(), 'diterima', nextSeq()
  );
  bumpStat('reportsReceived');
  return { id };
}));

api.post('/wallets/:address/faucet', handle((req) => {
  const { wallet } = requireVerifiedWallet(req, req.params.address);
  getWallet(wallet);
  db.prepare('UPDATE wallets SET matic = matic + 5, idrx = idrx + ?, usdc = usdc + ?, usdt = usdt + ? WHERE LOWER(address) = LOWER(?)').run(
    FAUCET_AMOUNTS.IDRX, FAUCET_AMOUNTS.USDC, FAUCET_AMOUNTS.USDT, wallet
  );
  return { ok: true };
}));

api.post('/reset', handle(() => {
  seedDatabase();
  orderLimiter.reset();
  return { ok: true };
}));

api.use((_req, res) => {
  res.status(404).json({ error: 'Endpoint tidak ditemukan', code: 'NOT_FOUND' });
});

