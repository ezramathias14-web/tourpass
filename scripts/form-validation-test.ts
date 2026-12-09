// Uji validasi form & logika frontend lintas kategori (Functional, Negative, Boundary, Status/Blockchain).
// Jalankan: npm run test:forms
import { SmartPass } from '../src/data/destinations';
import { validateCheckoutForm, validateReportForm, validateTicketCodeForm, validateTransferForm } from '../src/data/formValidation';
import { normalizeTransactionStatus } from '../src/data/blockchain';
import { runBotAttack } from '../src/data/botSimulation';

let passed = 0;
let failed = 0;
const expect = (category: string, name: string, ok: boolean, detail?: unknown) => {
  if (ok) passed++;
  else failed++;
  console.log(`${ok ? '✓' : '✗'} [${category}] ${name}${ok ? '' : ' → ' + JSON.stringify(detail)}`);
};

const pass = {
  tokenId: 1042, destId: 'bromo', visitDate: 'Besok, 8 Okt', pricePaid: 150000, status: 'active',
  holderName: 'Ezra M.', holderNik: '3308121205950001', transferCount: 0, isOnChain: false
} as SmartPass;
const human = { humanVerified: true, holdMs: 1600, formSeconds: 8, existingPasses: [pass], destId: 'komodo', visitDate: 'Minggu, 12 Okt' };

// Functional
let r = validateCheckoutForm({ ...human, guests: [{ name: 'Budi Santoso', nik: '3578015501920003' }] });
expect('Functional', 'Form checkout normal lolos', r.ok, r);

let t = validateTransferForm({ pass, allPasses: [pass], name: 'Dewi Lestari', nik: '3578015501920005', price: 150000 });
expect('Functional', 'Pengalihan nama dengan harga tepat batas asli lolos', t.ok, t);
expect('Functional', 'Laporan lengkap dengan format valid lolos', validateReportForm({ contact: '@calo_bromo', offeredPrice: '450000', note: 'jual 3x' }).ok);

// Negative & T-24
r = validateCheckoutForm({ ...human, guests: [{ name: '', nik: '3578015501920003' }] });
expect('Negative', 'T-24: Nama kosong menampilkan pesan wajib diisi & tidak memicu nikRejected', !r.ok && /wajib diisi/i.test(r.guestErrors?.[0] ?? '') && r.kind === undefined, r);

r = validateCheckoutForm({ ...human, guests: [{ name: 'Ab', nik: '3578015501920003' }] });
expect('Negative', 'T-24: Nama terlalu pendek (2 huruf) menampilkan minimal 3 karakter & tidak memicu nikRejected', !r.ok && /minimal 3 karakter/i.test(r.guestErrors?.[0] ?? '') && r.kind === undefined, r);

r = validateCheckoutForm({ ...human, guests: [{ name: 'A', nik: '3578015501920003' }, { name: 'Budi', nik: '3578015501920003' }] });
expect('Negative', 'Nama pendek & NIK ganda ditandai per pengunjung', !r.ok && r.code === 'INVALID_GUESTS' && /minimal 3 karakter/i.test(r.guestErrors?.[0] ?? '') && /sudah dipakai/i.test(r.guestErrors?.[1] ?? ''), r);

r = validateCheckoutForm({ ...human, guests: [{ name: 'Calo', nik: '12345' }] });
expect('Negative', 'NIK bukan 16 digit ditolak', !r.ok && /16 digit/.test(r.guestErrors?.[0] ?? '') && r.kind === 'nik', r);

r = validateCheckoutForm({ ...human, guests: [{ name: 'Calo', nik: '9999121205950001' }] });
expect('Negative', 'Kode provinsi NIK salah ditolak', !r.ok && /provinsi/.test(r.guestErrors?.[0] ?? '') && r.kind === 'nik', r);

r = validateCheckoutForm({ ...human, destId: 'bromo', visitDate: 'Besok, 8 Okt', guests: [{ name: 'Ezra M.', nik: '3308121205950001' }] });
expect('Negative', '1 NIK = 1 tiket per kunjungan (ditolak duplikat)', !r.ok && /sudah memegang/.test(r.guestErrors?.[0] ?? '') && r.kind === 'nik', r);

r = validateCheckoutForm({ ...human, humanVerified: false, holdMs: 0, guests: [{ name: 'Budi Santoso', nik: '3578015501920003' }] });
expect('Negative', 'Tanpa verifikasi manusia ditolak', !r.ok && r.code === 'NOT_VERIFIED', r);

t = validateTransferForm({ pass, allPasses: [pass], name: '', nik: '3578015501920005', price: 150000 });
expect('Negative', 'T-24: Transfer nama penerima kosong ditolak (BAD_NAME wajib diisi)', !t.ok && t.code === 'BAD_NAME' && /wajib diisi/i.test(t.message ?? ''), t);

t = validateTransferForm({ pass, allPasses: [pass], name: 'Jo', nik: '3578015501920005', price: 150000 });
expect('Negative', 'T-24: Transfer nama penerima 2 huruf ditolak (BAD_NAME minimal 3 karakter)', !t.ok && t.code === 'BAD_NAME' && /minimal 3 karakter/i.test(t.message ?? ''), t);

t = validateTransferForm({ pass, allPasses: [pass], name: 'Dewi Lestari', nik: '3578015501920005', price: -5000 });
expect('Negative', 'Harga transfer negatif ditolak (BAD_PRICE)', !t.ok && t.code === 'BAD_PRICE', t);

t = validateTransferForm({ pass, allPasses: [pass], name: 'Ezra M.', nik: '3308121205950001', price: 0 });
expect('Negative', 'Alihkan ke NIK sendiri ditolak (SAME_NIK)', !t.ok && t.code === 'SAME_NIK', t);

expect('Negative', 'Laporan tanpa kontak ditolak', !validateReportForm({ contact: 'ab', offeredPrice: '', note: '' }).ok);
expect('Negative', 'Kode tiket tanpa nomor ditolak', !validateTicketCodeForm('TP-ABC').ok);

// Boundary & T-25
r = validateCheckoutForm({ ...human, guests: Array.from({ length: 4 }, (_, i) => ({ name: 'Tamu ' + (i + 1), nik: '357801550192000' + (i + 1) })) });
expect('Boundary', 'Tepat 4 tiket dalam satu pesanan diterima', r.ok, r);

r = validateCheckoutForm({ ...human, guests: Array.from({ length: 5 }, (_, i) => ({ name: 'Tamu ' + i, nik: '357801550192000' + i })) });
expect('Boundary', '5 tiket (melebihi batas 4) ditolak', !r.ok && r.code === 'TOO_MANY_TICKETS', r);

r = validateCheckoutForm({ ...human, formSeconds: 1.2, guests: [{ name: 'Budi Santoso', nik: '3578015501920003' }] });
expect('Boundary', 'Form 1.20 dtk (< 4.00 dtk) dianggap bot', !r.ok && r.code === 'TOO_FAST', r);

r = validateCheckoutForm({ ...human, formSeconds: 3.99, guests: [{ name: 'Budi Santoso', nik: '3578015501920003' }] });
expect('Boundary', 'T-25: Form 3.99 dtk ditolak dan menampilkan 3.99 (tidak membulat ke 4.0)', !r.ok && r.code === 'TOO_FAST' && (r.message ?? '').includes('3.99 dtk') && !(r.message ?? '').includes('(4.0 '), r);

r = validateCheckoutForm({ ...human, formSeconds: 4.0, guests: [{ name: 'Budi Santoso', nik: '3578015501920003' }] });
expect('Boundary', 'T-25: Form tepat 4.00 dtk diterima (batas minimal)', r.ok, r);

t = validateTransferForm({ pass, allPasses: [pass], name: 'Calo', nik: '3578015501920005', price: 150001 });
expect('Boundary', 'Pengalihan Rp 150.001 (Rp 1 di atas harga beli) ditolak (OVERPRICE)', !t.ok && t.code === 'OVERPRICE', t);

t = validateTransferForm({ pass: { ...pass, transferCount: 1 }, allPasses: [pass], name: 'Dewi Lestari', nik: '3578015501920005', price: 0 });
expect('Boundary', 'Pengalihan ke-2 ditolak (TRANSFER_LIMIT)', !t.ok && t.code === 'TRANSFER_LIMIT', t);

// Status & Anti-Bot Stress
const bots = runBotAttack(500, [pass]);
expect('Negative', '500 simulasi serangan bot: 0 lolos, 500 diblokir', bots.allowed === 0 && bots.blocked === 500, bots);

expect(
  'Blockchain',
  'T-12: Pemetaan status transaksi membedakan SUCCESS, REVERTED, PENDING, FAILED',
  normalizeTransactionStatus('REVERTED') === 'REVERTED' &&
    normalizeTransactionStatus('SUCCESS') === 'SUCCESS' &&
    normalizeTransactionStatus('PENDING') === 'PENDING' &&
    normalizeTransactionStatus('FAILED') === 'FAILED'
);

console.log(`\nRingkasan Uji Frontend: ${passed} lulus, ${failed} gagal`);
process.exit(failed ? 1 : 0);
