import crypto from 'crypto';

// ---------- QR dinamis ----------
// Kode QR = HMAC(secret, tokenId:jendela) dengan jendela waktu 15 detik.
// Tanpa secret server, kode berikutnya tidak bisa ditebak; screenshot lama otomatis kedaluwarsa.
export const QR_WINDOW_MS = 15_000;
const QR_SECRET = process.env.QR_SECRET || crypto.randomBytes(32).toString('hex');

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
