import crypto from 'crypto';
import { ethers } from 'ethers';

// ---------- QR dinamis ----------
// Kode QR = HMAC(secret, tokenId:jendela) dengan jendela waktu 15 detik.
// Tanpa secret server, kode berikutnya tidak bisa ditebak; screenshot lama otomatis kedaluwarsa.
export const QR_WINDOW_MS = 15_000;
const QR_SECRET = process.env.QR_SECRET || crypto.randomBytes(32).toString('hex');
const WALLET_SESSION_SECRET = process.env.WALLET_SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const CHALLENGE_TTL_MS = 5 * 60_000;
const SESSION_TTL_MS = 4 * 60 * 60_000;

const qrCodeFor = (tokenId: number, window: number) =>
  'SEC-' + crypto.createHmac('sha256', QR_SECRET).update(`${tokenId}:${window}`).digest('hex').slice(0, 8).toUpperCase();

export const currentQr = (tokenId: number, now = Date.now()) => {
  const window = Math.floor(now / QR_WINDOW_MS);
  return {
    code: qrCodeFor(tokenId, window),
    expiresInMs: (window + 1) * QR_WINDOW_MS - now
  };
};

/** Terima kode jendela sekarang atau satu jendela sebelumnya (toleransi jaringan lambat). */
export const isQrValid = (tokenId: number, code: string, now = Date.now()) => {
  const window = Math.floor(now / QR_WINDOW_MS);
  const expected = [qrCodeFor(tokenId, window), qrCodeFor(tokenId, window - 1)];
  return expected.some((e) => e.length === code.length && crypto.timingSafeEqual(Buffer.from(e), Buffer.from(code)));
};

// ---------- Verifikasi Identitas Dompet (EIP-191 + HMAC Bearer Token) ----------

export const normalizeEvmAddress = (raw: unknown): string | null => {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!/^0x[a-fA-F0-9]{40}$/.test(trimmed)) return null;
  try {
    return ethers.getAddress(trimmed.toLowerCase());
  } catch {
    return null;
  }
};

interface WalletChallengeEntry {
  address: string;
  message: string;
  expiresAt: number;
}

const challengeStore = new Map<string, WalletChallengeEntry>();

const pruneChallenges = (now = Date.now()) => {
  for (const [nonce, entry] of challengeStore.entries()) {
    if (entry.expiresAt <= now) challengeStore.delete(nonce);
  }
};

export const issueWalletChallenge = (rawAddress: unknown) => {
  const address = normalizeEvmAddress(rawAddress);
  if (!address) return null;
  const now = Date.now();
  pruneChallenges(now);
  const nonce = crypto.randomBytes(16).toString('hex');
  const expiresAt = now + CHALLENGE_TTL_MS;
  const message = [
    'TourPass Nusantara — Verifikasi Kepemilikan Dompet',
    `Alamat: ${address}`,
    `Nonce: ${nonce}`,
    `Berlaku hingga: ${new Date(expiresAt).toISOString()}`
  ].join('\n');
  challengeStore.set(nonce, { address, message, expiresAt });
  return { address, nonce, message, expiresAt };
};

export interface WalletSessionPayload {
  wallet: string;
  mode: 'signature' | 'demo';
  exp: number;
}

const signToken = (payload: WalletSessionPayload): string => {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', WALLET_SESSION_SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
};

export const issueWalletSessionToken = (address: string, mode: 'signature' | 'demo') => {
  const normalized = normalizeEvmAddress(address);
  if (!normalized) throw new Error('Invalid EVM address');
  const exp = Date.now() + SESSION_TTL_MS;
  return {
    token: signToken({ wallet: normalized, mode, exp }),
    address: normalized,
    mode,
    expiresAt: exp
  };
};

export const verifyWalletChallengeSignature = (params: {
  address: unknown;
  nonce: unknown;
  signature: unknown;
}): { ok: true; session: ReturnType<typeof issueWalletSessionToken> } | { ok: false; code: string; error: string } => {
  const address = normalizeEvmAddress(params.address);
  if (!address) {
    return { ok: false, code: 'BAD_WALLET', error: 'Format alamat dompet tidak valid.' };
  }
  const nonce = typeof params.nonce === 'string' ? params.nonce.trim() : '';
  const signature = typeof params.signature === 'string' ? params.signature.trim() : '';
  if (!nonce || !signature) {
    return { ok: false, code: 'BAD_SIGNATURE', error: 'Nonce dan tanda tangan dompet wajib disertakan.' };
  }
  const entry = challengeStore.get(nonce);
  challengeStore.delete(nonce); // nonce sekali pakai (anti-replay)
  if (!entry || entry.expiresAt <= Date.now()) {
    return { ok: false, code: 'CHALLENGE_EXPIRED', error: 'Tantangan verifikasi dompet sudah kedaluwarsa. Coba hubungkan ulang.' };
  }
  if (entry.address.toLowerCase() !== address.toLowerCase()) {
    return { ok: false, code: 'WALLET_MISMATCH', error: 'Alamat dompet tidak sesuai dengan permintaan tantangan.' };
  }

  try {
    const recovered = ethers.verifyMessage(entry.message, signature);
    if (recovered.toLowerCase() !== address.toLowerCase()) {
      return { ok: false, code: 'INVALID_SIGNATURE', error: 'Tanda tangan kriptografis tidak cocok dengan alamat dompet.' };
    }
    return { ok: true, session: issueWalletSessionToken(address, 'signature') };
  } catch {
    return { ok: false, code: 'INVALID_SIGNATURE', error: 'Format tanda tangan dompet tidak valid.' };
  }
};

export const verifyWalletSessionHeader = (authHeader: unknown): WalletSessionPayload | null => {
  if (typeof authHeader !== 'string') return null;
  const match = authHeader.match(/^Bearer\s+([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/);
  if (!match) return null;
  const [body, sig] = match[1].split('.');
  const expectedSig = crypto.createHmac('sha256', WALLET_SESSION_SECRET).update(body).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as WalletSessionPayload;
    if (!parsed || typeof parsed.wallet !== 'string' || typeof parsed.exp !== 'number') return null;
    if (parsed.exp <= Date.now()) return null;
    const normalized = normalizeEvmAddress(parsed.wallet);
    if (!normalized) return null;
    if (parsed.mode !== 'signature' && parsed.mode !== 'demo') return null;
    return { wallet: normalized, mode: parsed.mode, exp: parsed.exp };
  } catch {
    return null;
  }
};

// ---------- Rate limiter ----------
// Sliding window sederhana di memori: maks. `limit` permintaan per `windowMs` per kunci (IP).
export const createRateLimiter = (limit: number, windowMs: number) => {
  const hits = new Map<string, number[]>();
  return {
    limit,
    /** true = boleh lanjut, false = melebihi batas */
    take(key: string, now = Date.now()) {
      const recent = (hits.get(key) || []).filter((t) => now - t < windowMs);
      if (recent.length >= limit) {
        hits.set(key, recent);
        return false;
      }
      recent.push(now);
      hits.set(key, recent);
      return true;
    },
    reset() {
      hits.clear();
    }
  };
};

export const ORDER_LIMIT_PER_MINUTE = 10;
export const orderLimiter = createRateLimiter(ORDER_LIMIT_PER_MINUTE, 60_000);
