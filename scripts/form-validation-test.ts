// Uji validasi form frontend (tanpa browser/server). Jalankan: npm run test:forms
import { SmartPass } from '../src/data/destinations';
import { validateCheckoutForm, validateReportForm, validateTicketCodeForm, validateTransferForm } from '../src/data/formValidation';
import { runBotAttack } from '../src/data/botSimulation';

let passed = 0;
let failed = 0;
const expect = (name: string, ok: boolean, detail?: unknown) => {
  if (ok) passed++;
  else failed++;
  console.log(`${ok ? '✓' : '✗'} ${name}${ok ? '' : ' → ' + JSON.stringify(detail)}`);
};

const pass = {
  tokenId: 1042, destId: 'bromo', visitDate: 'Besok, 8 Okt', pricePaid: 150000, status: 'active',
  holderName: 'Ezra M.', holderNik: '3308121205950001', transferCount: 0
} as SmartPass;
const human = { humanVerified: true, holdMs: 1600, formSeconds: 8, existingPasses: [pass], destId: 'komodo', visitDate: 'Minggu, 12 Okt' };

let r = validateCheckoutForm({ ...human, guests: [{ name: 'Budi Santoso', nik: '3578015501920003' }] });
expect('Form normal lolos', r.ok, r);

r = validateCheckoutForm({ ...human, guests: [{ name: 'A', nik: '3578015501920003' }, { name: 'Budi', nik: '3578015501920003' }] });
expect('Nama terlalu pendek & NIK ganda ditandai', !r.ok && r.code === 'INVALID_GUESTS' && !!r.guestErrors?.[0] && !!r.guestErrors?.[1], r);

r = validateCheckoutForm({ ...human, guests: [{ name: 'Calo', nik: '12345' }] });
expect('NIK bukan 16 digit ditolak', !r.ok && /16 digit/.test(r.guestErrors?.[0] ?? ''), r);

r = validateCheckoutForm({ ...human, guests: [{ name: 'Calo', nik: '9999121205950001' }] });
expect('Kode provinsi NIK salah ditolak', !r.ok && /provinsi/.test(r.guestErrors?.[0] ?? ''), r);

r = validateCheckoutForm({ ...human, destId: 'bromo', visitDate: 'Besok, 8 Okt', guests: [{ name: 'Ezra M.', nik: '3308121205950001' }] });
expect('1 NIK = 1 tiket per kunjungan', !r.ok && /sudah memegang/.test(r.guestErrors?.[0] ?? ''), r);

r = validateCheckoutForm({ ...human, guests: Array.from({ length: 5 }, (_, i) => ({ name: 'Tamu ' + i, nik: '357801550192000' + i })) });
expect('Lebih dari 4 tiket ditolak', !r.ok && r.code === 'TOO_MANY_TICKETS', r);

r = validateCheckoutForm({ ...human, humanVerified: false, holdMs: 0, guests: [{ name: 'Budi Santoso', nik: '3578015501920003' }] });
expect('Tanpa verifikasi manusia ditolak', !r.ok && r.code === 'NOT_VERIFIED', r);

r = validateCheckoutForm({ ...human, formSeconds: 1.2, guests: [{ name: 'Budi Santoso', nik: '3578015501920003' }] });
expect('Form < 4 dtk dianggap bot', !r.ok && r.code === 'TOO_FAST', r);

let t = validateTransferForm({ pass, allPasses: [pass], name: 'Calo', nik: '3578015501920005', price: 450000 });
expect('Pengalihan mark-up ditolak', !t.ok && t.code === 'OVERPRICE', t);
t = validateTransferForm({ pass, allPasses: [pass], name: 'Dewi Lestari', nik: '3578015501920005', price: 150000 });
expect('Pengalihan harga asli lolos', t.ok, t);
t = validateTransferForm({ pass: { ...pass, transferCount: 1 }, allPasses: [pass], name: 'Dewi Lestari', nik: '3578015501920005', price: 0 });
expect('Pengalihan kedua ditolak', !t.ok && t.code === 'TRANSFER_LIMIT', t);
t = validateTransferForm({ pass, allPasses: [pass], name: 'Ezra M.', nik: '3308121205950001', price: 0 });
expect('Alihkan ke NIK sendiri ditolak', !t.ok && t.code === 'SAME_NIK', t);

expect('Laporan tanpa kontak ditolak', !validateReportForm({ contact: 'ab', offeredPrice: '', note: '' }).ok);
expect('Laporan lengkap lolos', validateReportForm({ contact: '@calo_bromo', offeredPrice: '450000', note: 'jual 3x' }).ok);
expect('Kode tiket tanpa nomor ditolak', !validateTicketCodeForm('TP-ABC').ok);

const bots = runBotAttack(500, [pass]);
expect('500 pengisian form bot, 0 lolos', bots.allowed === 0 && bots.blocked === 500, bots);

console.log(`\n${passed} lulus, ${failed} gagal`);
process.exit(failed ? 1 : 0);
