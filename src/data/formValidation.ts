import { SmartPass } from './destinations';
import { ANTI_CALO_RULES, GuestInput, checkOrderGuests, validateNik } from './antiCalo';

/**
 * Validasi semua form TourPass. Dijalankan di browser (frontend);
 * server hanya menyimpan data yang sudah lolos validasi ini.
 * Fungsi-fungsi di sini murni (tanpa React) sehingga dipakai bersama oleh form,
 * panel Simulasi Anti-Calo, dan skrip uji `npm run test:forms`.
 */

export type RejectionKind = 'bot' | 'nik' | 'overprice' | 'fake';

export interface FormResult {
  ok: boolean;
  /** Kode penolakan, mis. TOO_FAST, INVALID_GUESTS */
  code?: string;
  message?: string;
  /** Jenis penolakan untuk statistik Pusat Anti-Calo */
  kind?: RejectionKind;
  count?: number;
  guestErrors?: (string | null)[];
}

const ok = (): FormResult => ({ ok: true });

// ---------- Checkout ----------

export interface CheckoutInput {
  guests: GuestInput[];
  existingPasses: SmartPass[];
  destId: string;
  visitDate: string;
  humanVerified: boolean;
  holdMs: number;
  formSeconds: number;
}

export const validateCheckoutForm = (input: CheckoutInput): FormResult => {
  if (input.guests.length === 0) return { ok: false, code: 'NO_GUESTS', message: 'Data pengunjung wajib diisi' };
  if (input.guests.length > ANTI_CALO_RULES.maxTicketsPerOrder) {
    return {
      ok: false,
      code: 'TOO_MANY_TICKETS',
      message: `Maksimal ${ANTI_CALO_RULES.maxTicketsPerOrder} tiket per transaksi`,
      kind: 'bot',
      count: 1
    };
  }
  const guestErrors = checkOrderGuests(input.guests, input.existingPasses, input.destId, input.visitDate);
  const failed = guestErrors.filter(Boolean).length;
  if (failed) {
    return {
      ok: false,
      code: 'INVALID_GUESTS',
      message: 'Data identitas pengunjung tidak lolos validasi',
      guestErrors,
      kind: 'nik',
      count: failed
    };
  }
  if (!input.humanVerified || input.holdMs < ANTI_CALO_RULES.humanHoldMs) {
    return {
      ok: false,
      code: 'NOT_VERIFIED',
      message: `Tahan tombol verifikasi manusia minimal ${ANTI_CALO_RULES.humanHoldMs / 1000} detik.`,
      kind: 'bot',
      count: 1
    };
  }
  if (input.formSeconds < ANTI_CALO_RULES.minFormSeconds) {
    return {
      ok: false,
      code: 'TOO_FAST',
      message: `Form diisi terlalu cepat (${input.formSeconds.toFixed(1)} dtk), pola khas bot calo. Verifikasi ulang.`,
      kind: 'bot',
      count: 1
    };
  }
  return ok();
};

// ---------- Pengalihan nama ----------

export interface TransferInput {
  pass: SmartPass;
  allPasses: SmartPass[];
  name: string;
  nik: string;
  price: number;
}

export const maxTransferPrice = (pass: SmartPass) =>
  Math.round(pass.pricePaid * (1 + ANTI_CALO_RULES.maxResaleMarkupPercent / 100));

export const validateTransferForm = (input: TransferInput): FormResult => {
  const { pass } = input;
  if (pass.status === 'redeemed') return { ok: false, code: 'REDEEMED', message: 'Tiket sudah dipakai' };
  if ((pass.transferCount ?? 0) >= ANTI_CALO_RULES.maxTransfersPerTicket) {
    return {
      ok: false,
      code: 'TRANSFER_LIMIT',
      message: `Tiket hanya boleh dialihkan ${ANTI_CALO_RULES.maxTransfersPerTicket} kali`,
      kind: 'overprice',
      count: 1
    };
  }
  if (input.price > maxTransferPrice(pass)) {
    return {
      ok: false,
      code: 'OVERPRICE',
      message: `DITOLAK: harga Rp ${input.price.toLocaleString('id-ID')} melebihi harga beli asli. Mark-up adalah ciri praktik calo.`,
      kind: 'overprice',
      count: 1
    };
  }
  if (input.nik.trim() === pass.holderNik) {
    return { ok: false, code: 'SAME_NIK', message: 'NIK penerima sama dengan pemegang tiket saat ini' };
  }
  const others = input.allPasses.filter((p) => p.tokenId !== pass.tokenId);
  const [guestError] = checkOrderGuests([{ name: input.name, nik: input.nik }], others, pass.destId, pass.visitDate);
  if (guestError) return { ok: false, code: 'INVALID_GUESTS', message: guestError, kind: 'nik', count: 1 };
  return ok();
};

// ---------- Lapor calo ----------

export const validateReportForm = (input: { contact: string; offeredPrice: string; note: string }): FormResult => {
  if (input.contact.trim().length < 3) {
    return { ok: false, code: 'BAD_REPORT', message: 'Isi akun, nomor, atau nama toko calo yang Anda temukan.' };
  }
  if (input.offeredPrice && !/^\d+$/.test(input.offeredPrice)) {
    return { ok: false, code: 'BAD_PRICE', message: 'Harga hanya boleh angka.' };
  }
  if (input.note.length > 280) return { ok: false, code: 'NOTE_TOO_LONG', message: 'Kronologi maksimal 280 karakter.' };
  return ok();
};

// ---------- Cek keaslian tiket ----------

export const validateTicketCodeForm = (code: string): FormResult =>
  /\d{4,}\s*$/.test(code.trim())
    ? ok()
    : { ok: false, code: 'BAD_CODE', message: 'Format kode tiket: TP-2026-BRM-xxxx' };

export { validateNik };
