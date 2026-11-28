import express, { Request, Response } from 'express';
import crypto from 'crypto';
import { DESTINATIONS } from '../src/data/destinations';
import { SMART_CONTRACT } from '../src/data/blockchain';
import { ANTI_CALO_RULES, maskNik, parseTicketCode } from '../src/data/antiCalo';
import { FAUCET_AMOUNTS, STABLECOINS, StablecoinSymbol, formatToken, idrToToken } from '../src/data/stablecoins';
import { SERVICE_FEE } from '../src/data/demo';
import { DEMO_WALLET, VISIT_DATES, appendLedgerTx, bumpStat, db, hashNik, nextSeq, seedDatabase, transaction } from './db';
import { currentQr, isQrValid, orderLimiter, ORDER_LIMIT_PER_MINUTE } from './security';

export const api = express.Router();

const COIN_COLUMN: Record<StablecoinSymbol, 'idrx' | 'usdc' | 'usdt'> = { IDRX: 'idrx', USDC: 'usdc', USDT: 'usdt' };

class ApiError extends Error {
  readonly keepChanges = true; // penolakan tetap dicatat (lihat transaction() di db.ts)
  constructor(public status: number, public code: string, message: string, public extra: Record<string, unknown> = {}) {
    super(message);
  }
}

/** Bungkus handler agar ApiError otomatis jadi respons JSON. */
const handle = (fn: (req: Request, res: Response) => unknown) => (req: Request, res: Response) => {
  try {
    const result = fn(req, res);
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
  holder_name: string; holder_nik: string; nik_hash: string; transfer_count: number; pay_symbol: string;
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
  paySymbol: r.pay_symbol
});

const getPass = (tokenId: number) => db.prepare('SELECT * FROM passes WHERE token_id = ?').get(tokenId) as PassRow | undefined;

const getWallet = (address: string) => {
  const w = db.prepare('SELECT * FROM wallets WHERE address = ?').get(address) as
    | { address: string; matic: number; idrx: number; usdc: number; usdt: number }
    | undefined;
  if (!w) throw new ApiError(404, 'WALLET_NOT_FOUND', 'Dompet tidak terdaftar');
  return w;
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

// ---------- Bentuk data ----------
// Validasi isi form (NIK, batas tiket, verifikasi manusia, dsb.) dilakukan di frontend
// (src/data/formValidation.ts). Server hanya memastikan bentuk data bisa disimpan.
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
// Endpoint
// =====================================================================

api.get('/health', handle(() => ({ status: 'ok', timestamp: new Date().toISOString() })));

/** Semua data yang dibutuhkan UI dalam satu panggilan. */
api.get('/state', handle((req) => {
  const wallet = String(req.query.wallet || DEMO_WALLET);
  const w = getWallet(wallet);
  const passes = (db.prepare('SELECT * FROM passes WHERE owner_wallet = ? ORDER BY token_id DESC').all(wallet) as PassRow[]).map((p) =>
    toPass(p, true)
  );
  const quotas = db.prepare('SELECT dest_id, visit_date, remaining FROM quotas').all() as { dest_id: string; visit_date: string; remaining: number }[];
  const blocks = (db.prepare('SELECT * FROM blocks ORDER BY block_number DESC LIMIT 12').all() as any[]).map((b) => ({
    blockNumber: b.block_number, blockHash: b.block_hash, parentHash: b.parent_hash, timestamp: ago(b.timestamp),
    txCount: b.tx_count, miner: b.miner, gasUsed: b.gas_used, gasLimit: b.gas_limit, baseFee: b.base_fee
  }));
  const transactions = (db.prepare('SELECT * FROM transactions ORDER BY seq DESC LIMIT 50').all() as any[]).map((t) => ({
    txHash: t.tx_hash, blockNumber: t.block_number, timestamp: ago(t.timestamp), from: t.from_addr, to: t.to_addr,
    method: t.method, tokenId: t.token_id, destName: t.dest_name, valueEth: t.value, gasFee: t.gas_fee, status: t.status, details: t.details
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
  const { kind, tokenId, detail } = req.body ?? {};
  const key = STAT_KEY[String(kind)];
  if (!key) throw new ApiError(400, 'BAD_KIND', 'Jenis penolakan tidak dikenal');
  const count = Math.min(1000, Math.max(1, Math.round(Number(req.body?.count) || 1)));
  return transaction(() => {
    bumpStat(key, count);
    // Percobaan mark-up dicatat sebagai transaksi REVERTED di buku besar
    const pass = kind === 'overprice' && tokenId ? getPass(Number(tokenId)) : undefined;
    if (pass) {
      appendLedgerTx({
        from: pass.owner_wallet, method: 'transferName', tokenId: pass.token_id, destName: findDestination(pass.dest_id).name,
        value: '0 IDRX', gasFee: '0.00021 MATIC', status: 'REVERTED',
        details: `REVERT "AntiCalo": ${String(detail || 'pengalihan melanggar aturan anti-calo').slice(0, 160)}`
      });
    }
    return { ok: true, stats: getStats() };
  });
}));

/** Simpan pesanan yang sudah lolos validasi form di frontend: potong saldo & kuota, cetak tiket. */
api.post('/orders', handle((req) => {
  const ip = clientIp(req);
  if (!orderLimiter.take(ip)) {
    bumpStat('botsBlocked');
    throw new ApiError(429, 'RATE_LIMITED', `Terlalu banyak pemesanan dari perangkat ini (maks. ${ORDER_LIMIT_PER_MINUTE}/menit).`);
  }

  const { wallet = DEMO_WALLET, destId, visitDate, slotTime, paySymbol } = req.body ?? {};
  const dest = findDestination(destId);
  if (!VISIT_DATES.includes(visitDate)) throw new ApiError(400, 'BAD_DATE', 'Tanggal kunjungan tidak tersedia');
  if (!dest.slots.some((s) => s.time === slotTime)) throw new ApiError(400, 'BAD_SLOT', 'Sesi masuk tidak tersedia');
  const coin = STABLECOINS.find((c) => c.symbol === paySymbol);
  if (!coin) throw new ApiError(400, 'BAD_TOKEN', 'Stablecoin tidak didukung');
  const guests = parseGuests(req.body?.guests);

  return transaction(() => {
    const quota = db.prepare('SELECT remaining FROM quotas WHERE dest_id = ? AND visit_date = ?').get(dest.id, visitDate) as { remaining: number };
    if (!quota || quota.remaining < guests.length) throw new ApiError(409, 'SOLD_OUT', 'Kuota untuk tanggal ini tidak mencukupi');

    // Harga dihitung server, bukan dari browser
    const totalIdr = dest.basePrice * guests.length + SERVICE_FEE;
    const tokenAmount = idrToToken(totalIdr, coin);
    const w = getWallet(wallet);
    const column = COIN_COLUMN[coin.symbol];
    if (w[column] < tokenAmount) {
      throw new ApiError(402, 'INSUFFICIENT_BALANCE', `Saldo ${coin.symbol} tidak cukup. Butuh ${formatToken(tokenAmount, coin.symbol)}, saldo ${formatToken(w[column], coin.symbol)}.`);
    }

    // Saldo & kuota dipotong
    db.prepare(`UPDATE wallets SET ${column} = ROUND(${column} - ?, 2) WHERE address = ?`).run(tokenAmount, wallet);
    db.prepare('UPDATE quotas SET remaining = remaining - ? WHERE dest_id = ? AND visit_date = ?').run(guests.length, dest.id, visitDate);

    const orderId = 'TP-' + new Date().toISOString().slice(0, 10).replace(/-/g, '') + '-' + crypto.randomInt(1000, 9999);
    const maxRow = db.prepare('SELECT MAX(token_id) AS m FROM passes').get() as { m: number | null };
    let nextTokenId = Math.max(maxRow.m ?? 1042, 1042) + 1;
    const perPass = Math.round((tokenAmount / guests.length) * 100) / 100;
    const insertPass = db.prepare(
      `INSERT INTO passes (token_id, order_id, dest_id, visit_date, slot_time, slot_number, price_paid, status, minted_at, tx_hash, block_number, owner_wallet, holder_name, holder_nik, nik_hash, transfer_count, pay_symbol)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?, ?, ?, ?, 0, ?)`
    );

    const tokenIds: number[] = [];
    let lastTx = '';
    guests.forEach((g, i) => {
      const tokenId = nextTokenId++;
      const { txHash, blockNumber } = appendLedgerTx({
        from: wallet,
        method: 'mintPass',
        tokenId,
        destName: dest.name,
        value: `${formatToken(perPass, coin.symbol)} (~Rp ${dest.basePrice.toLocaleString('id-ID')})`,
        gasFee: '0 (Paymaster Balai)',
        status: 'SUCCESS',
        details: `Cetak Pass ERC-721 #${tokenId} untuk ${g.name.trim()} (${dest.shortName}), dibayar ${coin.symbol} via transferFrom ke kontrak. Kuota terverifikasi on-chain.`
      });
      const slotNumber = (dest.id === 'bromo' ? 'Pos Cemoro Lawang · Jalur ' : 'Pintu Masuk · Sesi ') + String.fromCharCode(65 + i) + ` NO.${10 + i}`;
      insertPass.run(tokenId, orderId, dest.id, visitDate, slotTime, slotNumber, dest.basePrice, nowWib(), txHash, blockNumber, wallet, g.name.trim(), g.nik.trim(), hashNik(g.nik.trim()), coin.symbol);
      tokenIds.push(tokenId);
      lastTx = txHash;
    });

    db.prepare(
      'INSERT INTO orders (order_id, wallet, dest_id, visit_date, ticket_count, total_idr, pay_symbol, pay_amount, tx_hash, ip, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(orderId, wallet, dest.id, visitDate, guests.length, totalIdr, coin.symbol, tokenAmount, lastTx, ip, Date.now());

    return { orderId, tokenIds, txHash: lastTx, totalIdr, tokenAmount, paySymbol: coin.symbol };
  });
}));

// ---------- Tiket ----------

api.get('/passes/:id/qr', handle((req) => {
  const pass = getPass(Number(req.params.id));
  if (!pass) throw new ApiError(404, 'NOT_FOUND', 'Tiket tidak ditemukan');
  return currentQr(pass.token_id);
}));

api.post('/passes/:id/transfer', handle((req) => {
  const tokenId = Number(req.params.id);
  const { wallet = DEMO_WALLET, name, nik } = req.body ?? {};
  const price = Number(req.body?.price) || 0;

  return transaction(() => {
    const pass = getPass(tokenId);
    if (!pass) throw new ApiError(404, 'NOT_FOUND', 'Tiket tidak ditemukan');
    if (pass.owner_wallet !== wallet) throw new ApiError(403, 'NOT_OWNER', 'Bukan pemilik tiket');
    if (pass.status === 'redeemed') throw new ApiError(409, 'REDEEMED', 'Tiket sudah dipakai');
    const dest = findDestination(pass.dest_id);

    appendLedgerTx({
      from: wallet, method: 'transferName', tokenId, destName: dest.name, value: formatToken(price, 'IDRX'),
      gasFee: '0 (Paymaster Balai)', status: 'SUCCESS',
      details: `Pengalihan nama resmi token #${tokenId} ke ${String(name).trim()} seharga Rp ${price.toLocaleString('id-ID')} (≤ harga beli asli, pengalihan ${pass.transfer_count + 1}/${ANTI_CALO_RULES.maxTransfersPerTicket}).`
    });
    db.prepare('UPDATE passes SET holder_name = ?, holder_nik = ?, nik_hash = ?, transfer_count = transfer_count + 1 WHERE token_id = ?').run(
      String(name).trim(), String(nik).trim(), hashNik(String(nik).trim()), tokenId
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
  getWallet(req.params.address);
  db.prepare('UPDATE wallets SET matic = matic + 5, idrx = idrx + ?, usdc = usdc + ?, usdt = usdt + ? WHERE address = ?').run(
    FAUCET_AMOUNTS.IDRX, FAUCET_AMOUNTS.USDC, FAUCET_AMOUNTS.USDT, req.params.address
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

