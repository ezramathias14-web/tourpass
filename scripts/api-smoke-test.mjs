// Uji cepat API (penyimpanan data, saldo, kuota, gerbang). Jalankan saat server hidup: npm run test:api
// Validasi form diuji terpisah di frontend: npm run test:forms
// Catatan: data demo di-reset di awal dan akhir pengujian.
const BASE = process.env.API_URL || 'http://localhost:3000/api';
const WALLET = '0x71C8341E343A125f448cDcf8198f8286a88fa48F';

let passed = 0;
let failed = 0;
const call = async (method, path, body) => {
  const res = await fetch(BASE + path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined
  });
  return { status: res.status, body: await res.json() };
};
const expect = (name, ok, detail) => {
  if (ok) passed++;
  else failed++;
  console.log(`${ok ? '✓' : '✗'} ${name}${ok ? '' : ' → ' + JSON.stringify(detail)}`);
};
const state = async () => (await call('GET', `/state?wallet=${WALLET}`)).body;

await call('POST', '/reset');
const before = await state();

// 1. Simpan pesanan (form sudah divalidasi di frontend)
let r = await call('POST', '/orders', {
  wallet: WALLET, destId: 'borobudur', visitDate: 'Kamis, 9 Okt', slotTime: '05:30', paySymbol: 'USDC',
  guests: [{ name: 'Budi Santoso', nik: '3578015501920003' }], totalIdr: 1
});
expect('Pesanan tersimpan & tiket dicetak', r.status === 200 && r.body.tokenIds?.length === 1, r);
expect('Harga tetap dihitung server', r.body.totalIdr === 460000, r.body);
const tokenId = r.body.tokenIds?.[0];

const after = await state();
expect('Saldo USDC terpotong', after.wallet.balances.USDC < before.wallet.balances.USDC, after.wallet.balances);
const q = (s) => s.quotas.find((x) => x.dest_id === 'borobudur' && x.visit_date === 'Kamis, 9 Okt').remaining;
expect('Kuota berkurang 1', q(after) === q(before) - 1, { before: q(before), after: q(after) });
expect('Transaksi mintPass masuk buku besar', after.transactions[0]?.method === 'mintPass', after.transactions[0]);

// 2. Integritas data tetap dijaga server
r = await call('POST', '/orders', {
  wallet: WALLET, destId: 'borobudur', visitDate: 'Jumat, 10 Okt', slotTime: '05:30', paySymbol: 'USDT',
  guests: Array.from({ length: 4 }, (_, i) => ({ name: 'Tamu ' + i, nik: '357801550192001' + i }))
});
expect('Saldo kurang ditolak (402)', r.status === 402 && r.body.code === 'INSUFFICIENT_BALANCE', r);

// 3. Pengalihan nama tersimpan
r = await call('POST', `/passes/${tokenId}/transfer`, { wallet: WALLET, name: 'Dewi Lestari', nik: '3578015501920005', price: 455000 });
expect('Pengalihan nama tersimpan', r.status === 200, r);

// 4. Penolakan dari frontend dicatat ke statistik & buku besar
r = await call('POST', '/rejections', { kind: 'overprice', tokenId, detail: 'uji mark-up' });
expect('Penolakan mark-up tercatat', r.status === 200 && r.body.stats.overpriceReverted === before.stats.overpriceReverted + 1, r.body);
expect('Transaksi REVERTED masuk buku besar', (await state()).transactions[0]?.status === 'REVERTED');

// 5. Gerbang (pemindaian, bukan form: tetap diverifikasi server)
const qr = (await call('GET', `/passes/${tokenId}/qr`)).body;
r = await call('POST', '/gate/scan', { tokenId, code: 'SEC-DEADBEEF', ktpNik: '3578015501920005' });
expect('QR screenshot ditolak', r.body.status === 'stale', r);
r = await call('POST', '/gate/scan', { tokenId, code: qr.code, ktpNik: '3578015501920003' });
expect('KTP pemegang lama ditolak', r.body.status === 'mismatch', r);
r = await call('POST', '/gate/scan', { tokenId, code: qr.code, ktpNik: '3578015501920005' });
expect('QR + KTP cocok → masuk', r.body.status === 'valid', r);
r = await call('POST', '/gate/scan', { tokenId, code: qr.code, ktpNik: '3578015501920005' });
expect('Scan ulang ditolak (double-spend)', r.body.status === 'replay', r);

// 6. Cek keaslian publik
r = await call('GET', `/verify/TP-2026-BRM-${tokenId}`);
expect('Verifikasi publik: NIK tersamar', r.body.found && r.body.pass.holderNik.includes('****'), r);
r = await call('GET', '/verify/TP-2026-BRM-9999');
expect('Kode tidak terdaftar', r.body.found === false, r);

// 7. Laporan
r = await call('POST', '/reports', { platform: 'Instagram', contact: '@calo_uji', destName: 'Bromo', offeredPrice: 450000, note: 'uji' });
expect('Laporan tersimpan', r.status === 200 && /^LPR-/.test(r.body.id), r);

console.log(`\n${passed} lulus, ${failed} gagal`);
await call('POST', '/reset');
process.exit(failed ? 1 : 0);
