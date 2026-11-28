import { SmartPass } from './destinations';
import { validateCheckoutForm } from './formValidation';

/** NIK acak berstruktur valid (Jawa Timur) untuk data uji. */
export const randomNik = () => {
  const day = String(1 + Math.floor(Math.random() * 28)).padStart(2, '0');
  const month = String(1 + Math.floor(Math.random() * 12)).padStart(2, '0');
  const year = String(70 + Math.floor(Math.random() * 30));
  const seq = String(1000 + Math.floor(Math.random() * 8999));
  return `357801${day}${month}${year}${seq}`;
};

const LABELS: Record<string, string> = {
  TOO_MANY_TICKETS: 'Ditolak: borong > 4 tiket',
  INVALID_GUESTS: 'Ditolak: NIK ganda / tidak valid',
  NOT_VERIFIED: 'Ditolak: tanpa verifikasi manusia',
  TOO_FAST: 'Ditolak: form diisi terlalu cepat'
};

export interface BotAttackResult {
  requests: number;
  blocked: number;
  allowed: number;
  breakdown: { code: string; label: string; count: number }[];
}

/**
 * Simulasikan bot calo mengisi form checkout berkali-kali dengan pola khas bot:
 * borong banyak tiket, satu NIK dipakai berulang, melewati verifikasi, atau mengisi form dalam milidetik.
 * Setiap percobaan diperiksa oleh validateCheckoutForm yang sama dengan form checkout asli.
 */
export const runBotAttack = (requests: number, existingPasses: SmartPass[]): BotAttackResult => {
  const counts: Record<string, number> = {};
  let allowed = 0;
  const sharedNik = randomNik();

  for (let i = 0; i < requests; i++) {
    const pattern = i % 4;
    const guestCount = pattern === 0 ? 6 : 1 + (i % 4);
    const guests = Array.from({ length: guestCount }, (_, g) => ({
      name: `Bot ${i}-${g}`,
      nik: pattern === 1 ? sharedNik : randomNik()
    }));
    const result = validateCheckoutForm({
      guests,
      existingPasses,
      destId: 'komodo',
      visitDate: 'Minggu, 12 Okt',
      humanVerified: pattern === 3, // sebagian bot meniru tombol verifikasi...
      holdMs: pattern === 3 ? 1600 : 0,
      formSeconds: Math.random() * 0.5 // ...tetapi semua mengisi form dalam < 0,5 detik
    });
    if (result.ok) allowed++;
    else counts[result.code!] = (counts[result.code!] || 0) + 1;
  }

  const breakdown = Object.entries(counts).map(([code, count]) => ({ code, label: LABELS[code] || code, count }));
  return { requests, blocked: requests - allowed, allowed, breakdown };
};
