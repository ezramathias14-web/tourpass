import { SmartPass } from './destinations';

/**
 * Aturan Anti-Calo TourPass.
 * Semua angka di sini dipakai bersama oleh checkout, pengalihan tiket, gerbang & Pusat Anti-Calo,
 * sehingga aturan yang ditampilkan ke pengguna selalu sama dengan aturan yang benar-benar dijalankan.
 */
export const ANTI_CALO_RULES = {
  maxTicketsPerOrder: 4, // Maksimal tiket dalam satu transaksi
  ticketsPerNikPerVisit: 1, // Satu NIK hanya boleh memegang 1 tiket per destinasi per tanggal
  maxResaleMarkupPercent: 0, // Pengalihan tidak boleh lebih mahal dari harga beli asli
  maxTransfersPerTicket: 1, // Tiket hanya bisa dialihkan nama satu kali
  humanHoldMs: 1500, // Lama tahan tombol verifikasi manusia
  minFormSeconds: 4 // Form identitas yang terisi lebih cepat dari ini dianggap perilaku bot
};

export interface AntiCaloStats {
  botsBlocked: number;
  nikRejected: number;
  overpriceReverted: number;
  fakeTicketsRejected: number;
  reportsReceived: number;
}

export const INITIAL_ANTI_CALO_STATS: AntiCaloStats = {
  botsBlocked: 1284,
  nikRejected: 342,
  overpriceReverted: 97,
  fakeTicketsRejected: 58,
  reportsReceived: 3
};

export interface ScalperReport {
  id: string;
  platform: string;
  contact: string;
  destName: string;
  offeredPrice: number;
  note: string;
  reportedAt: string;
  status: 'diterima' | 'diverifikasi' | 'diblokir';
}

export const INITIAL_REPORTS: ScalperReport[] = [
  {
    id: 'LPR-0193',
    platform: 'Instagram',
    contact: '@tiketbromo_murah',
    destName: 'Gunung Bromo',
    offeredPrice: 450000,
    note: 'Menjual tiket sunrise 3x harga resmi, minta transfer dulu.',
    reportedAt: '6 Okt 2026',
    status: 'diblokir'
  },
  {
    id: 'LPR-0187',
    platform: 'WhatsApp',
    contact: '0813-xxxx-2210',
    destName: 'Candi Borobudur',
    offeredPrice: 900000,
    note: 'Menawarkan "jalur orang dalam" untuk naik struktur candi.',
    reportedAt: '4 Okt 2026',
    status: 'diverifikasi'
  },
  {
    id: 'LPR-0176',
    platform: 'Marketplace',
    contact: 'Toko WisataKilat',
    destName: 'Pulau Komodo',
    offeredPrice: 750000,
    note: 'Listing e-tiket tangkapan layar, NIK pemilik berbeda.',
    reportedAt: '1 Okt 2026',
    status: 'diblokir'
  }
];

// Kode provinsi Dukcapil yang valid untuk 2 digit awal NIK
const PROVINCE_CODES = new Set([
  11, 12, 13, 14, 15, 16, 17, 18, 19, 21, 31, 32, 33, 34, 35, 36, 51, 52, 53, 61, 62, 63, 64, 65,
  71, 72, 73, 74, 75, 76, 81, 82, 91, 92, 93, 94, 95, 96, 97
]);

/** Validasi struktur NIK: 16 digit, kode provinsi sah, tanggal lahir masuk akal (perempuan +40). */
export const validateNik = (nik: string): string | null => {
  const clean = nik.trim();
  if (!clean) return 'NIK KTP wajib diisi (16 digit angka)';
  if (!/^\d{16}$/.test(clean)) return 'NIK harus 16 digit angka';
  if (!PROVINCE_CODES.has(Number(clean.slice(0, 2)))) return 'Kode provinsi NIK tidak dikenal';
  let day = Number(clean.slice(6, 8));
  if (day > 40) day -= 40;
  const month = Number(clean.slice(8, 10));
  if (day < 1 || day > 31 || month < 1 || month > 12) return 'Tanggal lahir pada NIK tidak valid';
  if (/^(\d)\1+$/.test(clean.slice(12))) return 'Nomor urut NIK mencurigakan';
  return null;
};

export const maskNik = (nik: string) =>
  nik.length >= 16 ? `${nik.slice(0, 4)}********${nik.slice(-4)}` : nik;

export interface GuestInput {
  name: string;
  nik: string;
}

/**
 * Cek seluruh pengunjung dalam satu pesanan terhadap aturan anti-calo.
 * Mengembalikan pesan error per pengunjung (null jika lolos).
 */
export const checkOrderGuests = (
  guests: GuestInput[],
  existingPasses: SmartPass[],
  destId: string,
  visitDate: string
): (string | null)[] =>
  guests.map((g, idx) => {
    const cleanName = g.name.trim();
    if (cleanName.length === 0) return 'Nama lengkap sesuai KTP wajib diisi';
    if (cleanName.length < 3) return 'Nama lengkap sesuai KTP terlalu pendek (minimal 3 karakter)';
    const nikError = validateNik(g.nik);
    if (nikError) return nikError;
    const nik = g.nik.trim();
    if (guests.findIndex((other) => other.nik.trim() === nik) !== idx) {
      return 'NIK sudah dipakai pengunjung lain di pesanan ini';
    }
    const alreadyHolds = existingPasses.some(
      (p) => p.holderNik === nik && p.destId === destId && p.visitDate === visitDate && p.status !== 'redeemed'
    );
    if (alreadyHolds) return 'NIK ini sudah memegang tiket untuk destinasi & tanggal yang sama';
    return null;
  });

export const formatTicketCode = (tokenId: number) => `TP-2026-BRM-${tokenId}`;

/** Terima input bebas ("TP-2026-BRM-1042", "#1042", "1042") lalu kembalikan token ID. */
export const parseTicketCode = (input: string): number | null => {
  const match = input.trim().match(/(\d{4,})\s*$/);
  return match ? Number(match[1]) : null;
};
