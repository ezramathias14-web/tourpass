/**
 * Backend versi browser untuk hosting statis (Vercel) — perilakunya sama dengan server/routes.ts,
 * tetapi data disimpan di localStorage browser, bukan SQLite.
 * Dipakai saat build dengan VITE_API_MODE=local (lihat `npm run build:static`).
 */
import { DESTINATIONS } from '../data/destinations';
import { INITIAL_BLOCKS, INITIAL_TRANSACTIONS, SMART_CONTRACT, TransactionStatus, normalizeTransactionStatus } from '../data/blockchain';
import { ANTI_CALO_RULES, INITIAL_ANTI_CALO_STATS, INITIAL_REPORTS, maskNik, parseTicketCode, validateNik } from '../data/antiCalo';
import { FAUCET_AMOUNTS, INITIAL_STABLE_BALANCES, STABLECOINS, StablecoinSymbol, formatToken, idrToToken } from '../data/stablecoins';
import { DEMO_NIK, DEMO_WALLET, SERVICE_FEE, VISIT_DATES } from '../data/demo';

const STORAGE_KEY = 'tourpass-demo-db-v1';
const QR_WINDOW_MS = 15_000;

type PassRow = {
  token_id: number; dest_id: string; visit_date: string; slot_time: string; slot_number: string; price_paid: number;
  status: string; minted_at: string; redeemed_at: string | null; tx_hash: string; block_number: number; owner_wallet: string;
  holder_name: string; holder_nik: string; transfer_count: number; pay_symbol: string; is_on_chain?: boolean;
};
type TxRow = {
  txHash: string; blockNumber: number; timestamp: string; from: string; to: string; method: string; tokenId: number;
  destName: string; valueEth: string; gasFee: string; status: TransactionStatus; details: string; seq: number; isOnChain?: boolean;
};
type BlockRow = {
  blockNumber: number; blockHash: string; parentHash: string; timestamp: string; txCount: number;
  miner: string; gasUsed: string; gasLimit: string; baseFee: string;
};
type ReportRow = {
  id: string; platform: string; contact: string; destName: string; offeredPrice: number; note: string;
  reportedAt: string; status: string; seq: number;
};
interface Db {
  wallets: Record<string, { matic: number; IDRX: number; USDC: number; USDT: number }>;
  quotas: { dest_id: string; visit_date: string; remaining: number }[];
  passes: PassRow[];
  blocks: BlockRow[];
  transactions: TxRow[];
  reports: ReportRow[];
  stats: Record<string, number>;
  idempotencyKeys: string[];
  recentFingerprints?: Record<string, number>;
  qrSecret: string;
  seq: number;
}

export class LocalApiError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

const randomHex = (bytes = 32) =>
  '0x' + Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (b) => b.toString(16).padStart(2, '0')).join('');

const seed = (): Db => {
  const db: Db = {
    wallets: { [DEMO_WALLET]: { matic: 2.458, ...INITIAL_STABLE_BALANCES } },
    quotas: DESTINATIONS.flatMap((d) => VISIT_DATES.map((date) => ({ dest_id: d.id, visit_date: date, remaining: d.remainingQuota }))),
    passes: [
      {
        token_id: 1042, dest_id: 'bromo', visit_date: VISIT_DATES[0], slot_time: '03:30', slot_number: 'Jalur Cemoro Lawang · Pos 01',
        price_paid: 150000, status: 'active', minted_at: '7 Okt 2026, 14:20 WIB', redeemed_at: null,
        tx_hash: INITIAL_TRANSACTIONS[0].txHash, block_number: 18492024, owner_wallet: DEMO_WALLET,
        holder_name: 'Ezra M.', holder_nik: DEMO_NIK, transfer_count: 0, pay_symbol: 'IDRX'
      }
    ],
    blocks: INITIAL_BLOCKS.map((b) => ({ ...b })),
    transactions: INITIAL_TRANSACTIONS.map((t, i) => ({ ...t, seq: i - 100 })),
    reports: INITIAL_REPORTS.map((r, i) => ({ ...r, seq: -i })),
    stats: { ...INITIAL_ANTI_CALO_STATS },
    idempotencyKeys: [],
    qrSecret: randomHex(),
    seq: 0
  };
  const q = db.quotas.find((x) => x.dest_id === 'bromo' && x.visit_date === VISIT_DATES[0]);
  if (q) q.remaining -= 1;
  return db;
};

// Data disimpan di localStorage; bila tidak tersedia (mode privat) tetap jalan di memori
let memory: Db | null = null;
const load = (): Db => {
  if (memory) return memory;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    memory = raw ? (JSON.parse(raw) as Db) : seed();
  } catch {
    memory = seed();
  }
  return memory;
};
const save = (db: Db) => {
  memory = db;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch {
    // penyimpanan penuh / diblokir: data tetap ada selama tab terbuka
  }
};

const ago = (iso: string) => {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return iso;
  const s = Math.max(0, Math.round((Date.now() - t) / 1000));
  if (s < 5) return 'Baru saja';
  if (s < 60) return `${s} dtk lalu`;
  if (s < 3600) return `${Math.floor(s / 60)} mnt lalu`;
  return `${Math.floor(s / 3600)} jam lalu`;
};
const nowWib = () =>
  new Date().toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' }) + ' WIB';

// ---------- QR dinamis: HMAC-SHA256(secret, tokenId:jendela) via Web Crypto ----------
const hmacCode = async (secret: string, tokenId: number, window: number) => {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(`${tokenId}:${window}`)));
  return 'SEC-' + Array.from(sig.slice(0, 4), (b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
};
const currentQr = async (db: Db, tokenId: number) => {
  const now = Date.now();
  const window = Math.floor(now / QR_WINDOW_MS);
  return { code: await hmacCode(db.qrSecret, tokenId, window), expiresInMs: (window + 1) * QR_WINDOW_MS - now };
};
const isQrValid = async (db: Db, tokenId: number, code: string) => {
  const window = Math.floor(Date.now() / QR_WINDOW_MS);
  return code === (await hmacCode(db.qrSecret, tokenId, window)) || code === (await hmacCode(db.qrSecret, tokenId, window - 1));
};

const toPass = async (db: Db, r: PassRow, revealNik: boolean) => ({
  tokenId: r.token_id, destId: r.dest_id, visitDate: r.visit_date, slotTime: r.slot_time, slotNumber: r.slot_number,
  pricePaid: r.price_paid, status: r.status, mintedAt: r.minted_at, redeemedAt: r.redeemed_at, txHash: r.tx_hash,
  blockNumber: r.block_number, contractAddress: SMART_CONTRACT.address, tokenStandard: 'ERC-721', network: 'Polygon Amoy',
  ownerWallet: r.owner_wallet, ipfsMetadataUri: `ipfs://bafybeigx47${r.dest_id}${r.token_id}/metadata.json`, listPrice: null,
  securityHash: (await currentQr(db, r.token_id)).code, holderName: r.holder_name,
  holderNik: revealNik ? r.holder_nik : maskNik(r.holder_nik), refreshedAt: Date.now(), transferCount: r.transfer_count,
  paySymbol: r.pay_symbol, isOnChain: Boolean(r.is_on_chain)
});

const findDestination = (destId: string) => {
  const dest = DESTINATIONS.find((d) => d.id === destId);
  if (!dest) throw new LocalApiError(404, 'DEST_NOT_FOUND', 'Destinasi tidak ditemukan');
  return dest;
};
const getWallet = (db: Db, address: string) => {
  if (!db.wallets[address] && /^0x[a-fA-F0-9]{40}$/.test(address)) {
    db.wallets[address] = { matic: 0, ...INITIAL_STABLE_BALANCES };
  }
  const w = db.wallets[address];
  if (!w) throw new LocalApiError(404, 'WALLET_NOT_FOUND', 'Dompet tidak terdaftar');
  return w;
};
const getPass = (db: Db, tokenId: number) => db.passes.find((p) => p.token_id === tokenId);

const appendLedgerTx = (db: Db, tx: Omit<TxRow, 'txHash' | 'blockNumber' | 'timestamp' | 'to' | 'seq'> & { txHash?: string; blockNumber?: number }) => {
  const last = db.blocks.reduce<BlockRow | undefined>((m, b) => (!m || b.blockNumber > m.blockNumber ? b : m), undefined);
  const blockNumber = tx.blockNumber ?? (last?.blockNumber ?? 18492025) + 1;
  const txHash = tx.txHash ?? randomHex();
  const timestamp = new Date().toISOString();
  db.blocks.push({
    blockNumber, blockHash: randomHex(), parentHash: last?.blockHash ?? '0x0', timestamp, txCount: 1,
    miner: tx.isOnChain ? 'Polygon Amoy Testnet Node' : 'Simulasi Lokal · Validator #04', gasUsed: '380,240 (12.6%)', gasLimit: '30,000,000', baseFee: '28.2 Gwei'
  });
  db.transactions.push({ ...tx, txHash, blockNumber, timestamp, to: SMART_CONTRACT.address, seq: ++db.seq, isOnChain: Boolean(tx.isOnChain) });
  return { txHash, blockNumber };
};

const STAT_KEY: Record<string, string> = { bot: 'botsBlocked', nik: 'nikRejected', overprice: 'overpriceReverted', fake: 'fakeTicketsRejected' };

// ---------- Rute: method + path → handler ----------
type Handler = (db: Db, params: string[], body: any, query: URLSearchParams) => Promise<unknown> | unknown;
const routes: [string, RegExp, Handler][] = [
  ['GET', /^\/health$/, () => ({ status: 'ok', mode: 'browser', timestamp: new Date().toISOString() })],

  ['GET', /^\/state$/, async (db, _p, _b, query) => {
    const wallet = query.get('wallet') || DEMO_WALLET;
    const w = getWallet(db, wallet);
    const owned = db.passes.filter((p) => p.owner_wallet === wallet).sort((a, b) => b.token_id - a.token_id);
    return {
      wallet: { address: wallet, matic: w.matic, balances: { IDRX: w.IDRX, USDC: w.USDC, USDT: w.USDT } },
      passes: await Promise.all(owned.map((p) => toPass(db, p, true))),
      quotas: db.quotas,
      blocks: [...db.blocks].sort((a, b) => b.blockNumber - a.blockNumber).slice(0, 12).map((b) => ({ ...b, timestamp: ago(b.timestamp) })),
      transactions: [...db.transactions].sort((a, b) => b.seq - a.seq).slice(0, 50).map(({ seq: _s, ...t }) => ({ ...t, status: normalizeTransactionStatus(t.status), timestamp: ago(t.timestamp) })),
      reports: [...db.reports].sort((a, b) => b.seq - a.seq).map(({ seq: _s, ...r }) => ({ ...r, reportedAt: ago(r.reportedAt) })),
      stats: db.stats
    };
  }],

  ['POST', /^\/rejections$/, (db, _p, body) => {
    const key = STAT_KEY[String(body?.kind)];
    if (!key) throw new LocalApiError(400, 'BAD_KIND', 'Jenis penolakan tidak dikenal');
    const count = Math.min(1000, Math.max(1, Math.round(Number(body?.count) || 1)));
    db.stats[key] = (db.stats[key] || 0) + count;
    const pass = body?.kind === 'overprice' && body?.tokenId ? getPass(db, Number(body.tokenId)) : undefined;
    if (pass) {
      appendLedgerTx(db, {
        from: pass.owner_wallet, method: 'transferName', tokenId: pass.token_id, destName: findDestination(pass.dest_id).name,
        valueEth: '0 IDRX', gasFee: '0.00021 MATIC', status: 'REVERTED',
        details: `REVERT "AntiCalo": ${String(body?.detail || 'pengalihan melanggar aturan anti-calo').slice(0, 160)}`
      });
    }
    return { ok: true, stats: db.stats };
  }],

  ['POST', /^\/onchain\/identity-commitments$/, async (_db, _p, body) => {
    // Mode statis (tanpa server): komitmen dihitung di browser. Mode server memakai salt rahasia server.
    const niks: string[] = Array.isArray(body?.niks) ? body.niks.map((n: unknown) => String(n ?? '').trim()) : [];
    if (niks.length < 1 || niks.length > ANTI_CALO_RULES.maxTicketsPerOrder) {
      throw new LocalApiError(400, 'BAD_REQUEST', `Kirim 1–${ANTI_CALO_RULES.maxTicketsPerOrder} NIK`);
    }
    const commitments: string[] = [];
    for (const nik of niks) {
      const nikErr = validateNik(nik);
      if (nikErr) throw new LocalApiError(400, 'INVALID_GUESTS', nikErr);
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`tourpass-local-onchain-v2:${nik}`));
      commitments.push('0x' + Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join(''));
    }
    return { commitments };
  }],

  ['POST', /^\/orders$/, (db, _p, body) => {
    const { wallet = DEMO_WALLET, destId, visitDate, slotTime, paySymbol, idempotencyKey, onChainTxHash, onChainBlockNumber, onChainTokenIds } = body ?? {};
    const dest = findDestination(destId);
    if (!VISIT_DATES.includes(visitDate)) throw new LocalApiError(400, 'BAD_DATE', 'Tanggal kunjungan tidak tersedia');
    if (!dest.slots.some((s) => s.time === slotTime)) throw new LocalApiError(400, 'BAD_SLOT', 'Sesi masuk tidak tersedia');
    const coin = STABLECOINS.find((c) => c.symbol === paySymbol);
    if (!coin) throw new LocalApiError(400, 'BAD_TOKEN', 'Stablecoin tidak didukung');
    if (!Array.isArray(body?.guests) || body.guests.length === 0) throw new LocalApiError(400, 'BAD_REQUEST', 'Data pengunjung wajib diisi');
    const guests = body.guests.map((g: any) => ({ name: String(g?.name ?? '').trim(), nik: String(g?.nik ?? '').trim() }));

    if (guests.length > ANTI_CALO_RULES.maxTicketsPerOrder) {
      db.stats.botsBlocked += 1;
      throw new LocalApiError(400, 'TOO_MANY_TICKETS', `Maksimal ${ANTI_CALO_RULES.maxTicketsPerOrder} tiket per transaksi`);
    }
    const seen = new Set<string>();
    for (const g of guests) {
      if (g.name.length < 3) throw new LocalApiError(400, 'INVALID_GUESTS', 'Nama lengkap sesuai KTP wajib diisi');
      const nikErr = validateNik(g.nik);
      if (nikErr) throw new LocalApiError(400, 'INVALID_GUESTS', nikErr);
      if (seen.has(g.nik)) throw new LocalApiError(409, 'DUPLICATE_NIK', 'NIK tidak boleh dipakai dua kali dalam satu pesanan');
      seen.add(g.nik);
    }

    db.idempotencyKeys = db.idempotencyKeys || [];
    db.recentFingerprints = db.recentFingerprints || {};
    const cleanKey = typeof idempotencyKey === 'string' && idempotencyKey.trim() ? idempotencyKey.trim() : null;
    if (cleanKey && db.idempotencyKeys.includes(cleanKey)) {
      throw new LocalApiError(409, 'DUPLICATE_ORDER', 'Pesanan ganda ditolak: transaksi sudah diproses sebelumnya.');
    }
    const fp = [wallet.toLowerCase(), dest.id, visitDate, slotTime, ...guests.map((g: any) => g.nik)].join('|');
    if (db.recentFingerprints[fp] && Date.now() - db.recentFingerprints[fp] < 5000) {
      throw new LocalApiError(409, 'DUPLICATE_ORDER', 'Permintaan ganda beruntun ditolak. Tunggu beberapa detik sebelum memesan lagi.');
    }
    for (const g of guests) {
      const existing = db.passes.find(
        (p) => p.holder_nik === g.nik && p.dest_id === dest.id && p.visit_date === visitDate && p.status !== 'redeemed'
      );
      if (existing) {
        throw new LocalApiError(409, 'DUPLICATE_NIK', `Pesanan ditolak: NIK ini sudah memegang tiket aktif (#${existing.token_id}) untuk ${dest.shortName} pada ${visitDate}.`);
      }
    }

    const quota = db.quotas.find((q) => q.dest_id === dest.id && q.visit_date === visitDate);
    if (!quota || quota.remaining < guests.length) throw new LocalApiError(409, 'SOLD_OUT', 'Kuota untuk tanggal ini tidak mencukupi');
    const totalIdr = dest.basePrice * guests.length + SERVICE_FEE;
    const tokenAmount = idrToToken(totalIdr, coin);
    const w = getWallet(db, wallet);
    const symbol = coin.symbol as StablecoinSymbol;
    const validOnChainHash = typeof onChainTxHash === 'string' && /^0x[a-fA-F0-9]{64}$/.test(onChainTxHash.trim()) ? onChainTxHash.trim() : undefined;
    const isOnChain = Boolean(validOnChainHash);
    const chainTokenIds: number[] = Array.isArray(onChainTokenIds) ? onChainTokenIds.map(Number).filter((n: number) => Number.isInteger(n) && n > 0) : [];
    // Pesanan on-chain sudah dibayar mUSDC di Polygon Amoy: saldo simulasi tidak dipotong lagi.
    if (!isOnChain) {
      if (w[symbol] < tokenAmount) {
        throw new LocalApiError(402, 'INSUFFICIENT_BALANCE', `Saldo ${symbol} tidak cukup. Butuh ${formatToken(tokenAmount, symbol)}, saldo ${formatToken(w[symbol], symbol)}.`);
      }
      w[symbol] = Math.round((w[symbol] - tokenAmount) * 100) / 100;
    }
    quota.remaining -= guests.length;
    if (cleanKey) db.idempotencyKeys.push(cleanKey);
    db.recentFingerprints[fp] = Date.now();

    const orderId = 'TP-' + new Date().toISOString().slice(0, 10).replace(/-/g, '') + '-' + (1000 + Math.floor(Math.random() * 9000));
    let nextTokenId = Math.max(1042, ...db.passes.map((p) => p.token_id)) + 1;
    const perPass = Math.round((tokenAmount / guests.length) * 100) / 100;
    const tokenIds: number[] = [];
    let lastTx = '';
    guests.forEach((g: { name: string; nik: string }, i: number) => {
      const tokenId = nextTokenId++;
      const { txHash, blockNumber } = appendLedgerTx(db, {
        from: wallet, method: 'mintPass', tokenId, destName: dest.name,
        valueEth: `${formatToken(perPass, symbol)} (~Rp ${dest.basePrice.toLocaleString('id-ID')})`,
        gasFee: isOnChain ? 'Dibayar Wallet (Polygon Amoy)' : '0 (Simulasi Paymaster)',
        status: 'SUCCESS',
        txHash: i === 0 ? validOnChainHash : undefined,
        blockNumber: Number(onChainBlockNumber) || undefined,
        isOnChain,
        details: isOnChain
          ? `Cetak Pass ERC-721 #${tokenId}${chainTokenIds[i] ? ` (token on-chain #${chainTokenIds[i]})` : ''} untuk ${g.name} (${dest.shortName}), terkonfirmasi on-chain di Polygon Amoy.`
          : `Cetak Pass #${tokenId} untuk ${g.name} (${dest.shortName}), dibayar ${symbol} (dicatat di buku besar simulasi lokal).`
      });
      db.passes.push({
        token_id: tokenId, dest_id: dest.id, visit_date: visitDate, slot_time: slotTime,
        slot_number: (dest.id === 'bromo' ? 'Pos Cemoro Lawang · Jalur ' : 'Pintu Masuk · Sesi ') + String.fromCharCode(65 + i) + ` NO.${10 + i}`,
        price_paid: dest.basePrice, status: 'active', minted_at: nowWib(), redeemed_at: null, tx_hash: txHash, block_number: blockNumber,
        owner_wallet: wallet, holder_name: g.name, holder_nik: g.nik, transfer_count: 0, pay_symbol: symbol, is_on_chain: isOnChain
      });
      tokenIds.push(tokenId);
      lastTx = txHash;
    });
    return { orderId, tokenIds, txHash: validOnChainHash ?? lastTx, totalIdr, tokenAmount, paySymbol: symbol, isOnChain, chainTokenIds };
  }],

  ['GET', /^\/passes\/(\d+)\/qr$/, (db, [id]) => {
    const pass = getPass(db, Number(id));
    if (!pass) throw new LocalApiError(404, 'NOT_FOUND', 'Tiket tidak ditemukan');
    return currentQr(db, pass.token_id);
  }],

  ['POST', /^\/passes\/(\d+)\/transfer$/, (db, [id], body) => {
    const tokenId = Number(id);
    const { wallet = DEMO_WALLET, name, nik } = body ?? {};
    const rawPriceInput = body?.price;
    const parsedPrice = rawPriceInput === undefined || rawPriceInput === null || rawPriceInput === '' ? 0 : Number(rawPriceInput);
    const cleanName = String(name ?? '').trim();
    const cleanNik = String(nik ?? '').trim();
    const pass = getPass(db, tokenId);
    if (!pass) throw new LocalApiError(404, 'NOT_FOUND', 'Tiket tidak ditemukan');
    if (pass.owner_wallet.toLowerCase() !== String(wallet).toLowerCase()) throw new LocalApiError(403, 'NOT_OWNER', 'Bukan pemilik tiket');
    if (pass.status === 'redeemed') throw new LocalApiError(409, 'REDEEMED', 'Tiket sudah dipakai');
    if (pass.transfer_count >= ANTI_CALO_RULES.maxTransfersPerTicket) {
      throw new LocalApiError(409, 'TRANSFER_LIMIT', `Tiket hanya boleh dialihkan ${ANTI_CALO_RULES.maxTransfersPerTicket} kali`);
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      throw new LocalApiError(400, 'BAD_PRICE', 'Harga pengalihan tidak valid dan tidak boleh negatif.');
    }
    const price = Math.round(parsedPrice);
    const maxPrice = Math.round(pass.price_paid * (1 + ANTI_CALO_RULES.maxResaleMarkupPercent / 100));
    if (price > maxPrice) throw new LocalApiError(403, 'OVERPRICE', `DITOLAK: harga melebihi harga beli asli (Rp ${maxPrice.toLocaleString('id-ID')}).`);
    if (cleanName.length < 3) throw new LocalApiError(400, 'BAD_NAME', 'Nama lengkap penerima wajib diisi');
    const nikErr = validateNik(cleanNik);
    if (nikErr) throw new LocalApiError(400, 'INVALID_NIK', nikErr);
    if (cleanNik === pass.holder_nik) throw new LocalApiError(409, 'SAME_NIK', 'NIK penerima sama dengan pemegang saat ini');
    if (db.passes.some((p) => p.token_id !== tokenId && p.holder_nik === cleanNik && p.dest_id === pass.dest_id && p.visit_date === pass.visit_date && p.status !== 'redeemed')) {
      throw new LocalApiError(409, 'DUPLICATE_NIK', 'NIK penerima sudah memegang tiket aktif untuk destinasi & tanggal ini');
    }
    appendLedgerTx(db, {
      from: wallet, method: 'transferName', tokenId, destName: findDestination(pass.dest_id).name, valueEth: formatToken(price, 'IDRX'),
      gasFee: '0 (Simulasi Paymaster)', status: 'SUCCESS',
      details: `Pengalihan nama resmi token #${tokenId} ke ${cleanName} seharga Rp ${price.toLocaleString('id-ID')} (≤ harga beli asli, pengalihan ${pass.transfer_count + 1}/${ANTI_CALO_RULES.maxTransfersPerTicket}).`
    });
    pass.holder_name = cleanName;
    pass.holder_nik = cleanNik;
    pass.transfer_count += 1;
    return { ok: true };
  }],

  ['GET', /^\/verify\/(.+)$/, async (db, [code]) => {
    const tokenId = parseTicketCode(decodeURIComponent(code));
    const pass = tokenId !== null ? getPass(db, tokenId) : undefined;
    return pass ? { found: true, pass: await toPass(db, pass, false) } : { found: false };
  }],

  ['POST', /^\/gate\/scan$/, async (db, _p, body) => {
    const pass = getPass(db, Number(body?.tokenId));
    const reject = (status: string, extra: Record<string, unknown> = {}) => {
      db.stats.fakeTicketsRejected += 1;
      return { status, ...extra };
    };
    if (!pass) return reject('not_found');
    const view = await toPass(db, pass, false);
    if (pass.status === 'redeemed') return reject('replay', { pass: view });
    if (!(await isQrValid(db, pass.token_id, String(body?.code ?? '')))) return reject('stale', { pass: view });
    const ktpNik = String(body?.ktpNik ?? '').trim();
    if (ktpNik !== pass.holder_nik) return reject('mismatch', { pass: view, ktpNikMasked: maskNik(ktpNik) });
    const dest = findDestination(pass.dest_id);
    const { txHash, blockNumber } = appendLedgerTx(db, {
      from: SMART_CONTRACT.treasuryAddress, method: 'redeemTicket', tokenId: pass.token_id, destName: dest.name,
      valueEth: '0 IDRX', gasFee: '0.00031 MATIC', status: 'SUCCESS',
      details: `Petugas loket memvalidasi e-tiket #${pass.token_id} (${dest.shortName}). KTP cocok, state isRedeemed diubah ke true.`
    });
    pass.status = 'redeemed';
    pass.redeemed_at = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' }) + ' WIB';
    return { status: 'valid', pass: await toPass(db, pass, false), txHash, blockNumber };
  }],

  ['POST', /^\/reports$/, (db, _p, body) => {
    const id = 'LPR-' + String(200 + db.reports.length).padStart(4, '0');
    db.reports.push({
      id, platform: String(body?.platform || 'Lainnya'), contact: String(body?.contact ?? '').trim().slice(0, 80),
      destName: String(body?.destName || '-'), offeredPrice: Math.max(0, Math.round(Number(body?.offeredPrice) || 0)),
      note: String(body?.note || 'Tanpa keterangan tambahan.').slice(0, 280), reportedAt: new Date().toISOString(),
      status: 'diterima', seq: ++db.seq
    });
    db.stats.reportsReceived += 1;
    return { id };
  }],

  ['POST', /^\/wallets\/([^/]+)\/faucet$/, (db, [address]) => {
    const w = getWallet(db, decodeURIComponent(address));
    w.matic += 5;
    w.IDRX += FAUCET_AMOUNTS.IDRX;
    w.USDC += FAUCET_AMOUNTS.USDC;
    w.USDT += FAUCET_AMOUNTS.USDT;
    return { ok: true };
  }],

  ['POST', /^\/reset$/, (db) => {
    Object.assign(db, seed());
    return { ok: true };
  }]
];

/** Proses satu permintaan API di browser. Perubahan data disimpan hanya bila handler berhasil. */
export const handleLocalRequest = async (method: string, pathWithQuery: string, body?: unknown) => {
  const url = new URL(pathWithQuery, 'http://local');
  const route = routes.find(([m, re]) => m === method && re.test(url.pathname));
  if (!route) throw new LocalApiError(404, 'NOT_FOUND', 'Endpoint tidak ditemukan');
  const params = url.pathname.match(route[1])!.slice(1);
  const db: Db = structuredClone(load());
  const result = await route[2](db, params, body, url.searchParams);
  save(db);
  return JSON.parse(JSON.stringify(result));
};
