/**
 * Ekspor daftar slot kunjungan aplikasi ke blockchain/slots.json, dipakai
 * blockchain/scripts/configure-slots.ts untuk membuka slot di smart contract.
 * Jalankan ulang (`npm run onchain:slots`) setiap kali destinasi, tanggal, atau harga berubah.
 */
import { writeFileSync } from 'fs';
import path from 'path';
import { DESTINATIONS } from '../src/data/destinations';
import { VISIT_DATES } from '../src/data/demo';
import { STABLECOINS } from '../src/data/stablecoins';

const usdc = STABLECOINS.find((c) => c.symbol === 'USDC');
if (!usdc) throw new Error('Kurs USDC tidak ditemukan');

const slots = DESTINATIONS.flatMap((d) =>
  VISIT_DATES.flatMap((visitDate) =>
    d.slots.map((s) => ({
      destinationId: d.id,
      visitDate,
      slotTime: s.time,
      // Harga per orang dalam sen USD (mUSDC punya 6 desimal → dikali 10^4 di skrip konfigurasi)
      priceCents: Math.ceil((d.basePrice / usdc.idrPerToken) * 100),
      capacity: Math.max(d.remainingQuota, 1),
      active: s.left > 0
    }))
  )
);

const out = path.resolve(process.cwd(), 'blockchain', 'slots.json');
writeFileSync(out, JSON.stringify({ idrPerUsdc: usdc.idrPerToken, slots }, null, 2) + '\n');
console.log(`✔ ${slots.length} slot ditulis ke ${path.relative(process.cwd(), out)}`);
