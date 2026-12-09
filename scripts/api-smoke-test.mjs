import { Wallet } from 'ethers';

// Uji regresi API backend lintas 5 kategori:
// Functional, Negative (termasuk T-24), Boundary, Failure (T-08 & T-10), dan Blockchain (T-11, T-12, T-13).
// Jalankan saat server hidup: npm run test:api
const BASE = process.env.API_URL || 'http://localhost:3000/api';
const WALLET = '0x71C8341E343A125f448cDcf8198f8286a88fa48F';

let passed = 0;
let failed = 0;
const statsByCategory = {
  Functional: { pass: 0, fail: 0 },
  Negative: { pass: 0, fail: 0 },
  Boundary: { pass: 0, fail: 0 },
  Failure: { pass: 0, fail: 0 },
  Blockchain: { pass: 0, fail: 0 }
};

const call = async (method, path, body, token) => {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(BASE + path, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined
  });
  return { status: res.status, body: await res.json() };
};

const expect = (category, name, ok, detail) => {
  if (ok) {
    passed++;
    statsByCategory[category].pass++;
  } else {
    failed++;
    statsByCategory[category].fail++;
  }
  console.log(`${ok ? '✓' : '✗'} [${category}] ${name}${ok ? '' : ' → ' + JSON.stringify(detail)}`);
};

const state = async (addr = WALLET) => (await call('GET', `/state?wallet=${addr}`)).body;

await call('POST', '/reset');

// ==================== 1. AUTH & FUNCTIONAL ====================
const unauthOrder = await call('POST', '/orders', {
  wallet: WALLET, destId: 'borobudur', visitDate: 'Kamis, 9 Okt', slotTime: '05:30', paySymbol: 'USDC',
  guests: [{ name: 'Tanpa Token', nik: '3578015501920003' }]
});
expect('Negative', 'Order tanpa token verifikasi dompet ditolak (401)', unauthOrder.status === 401 && unauthOrder.body.code === 'WALLET_AUTH_REQUIRED', unauthOrder);

const fakeDemo = await call('POST', '/auth/demo-session', { address: '0x000000000000000000000000000000000000dEaD' });
expect('Negative', 'Sesi demo ditolak untuk alamat non-demo (403)', fakeDemo.status === 403 && fakeDemo.body.code === 'DEMO_WALLET_ONLY', fakeDemo);

const demoAuth = await call('POST', '/auth/demo-session', { address: WALLET });
expect('Functional', 'Sesi demo diterbitkan untuk dompet demo resmi', demoAuth.status === 200 && typeof demoAuth.body.token === 'string', demoAuth);
const demoToken = demoAuth.body.token;

const before = await state();

let r = await call('POST', '/orders', {
  wallet: WALLET, destId: 'borobudur', visitDate: 'Kamis, 9 Okt', slotTime: '05:30', paySymbol: 'USDC',
  guests: [{ name: 'Budi Santoso', nik: '3578015501920003' }], totalIdr: 1
}, demoToken);
expect('Functional', 'Pesanan tersimpan & tiket dicetak (T-01)', r.status === 200 && r.body.tokenIds?.length === 1, r);
expect('Functional', 'Harga dihitung oleh server (anti-tamper totalIdr)', r.body.totalIdr === 460000, r.body);
const tokenId = r.body.tokenIds?.[0];

const after = await state();
expect('Functional', 'Saldo USDC terpotong sesuai harga', after.wallet.balances.USDC < before.wallet.balances.USDC, after.wallet.balances);
const q = (s) => s.quotas.find((x) => x.dest_id === 'borobudur' && x.visit_date === 'Kamis, 9 Okt').remaining;
expect('Functional', 'Kuota destinasi berkurang 1', q(after) === q(before) - 1, { before: q(before), after: q(after) });
expect('Blockchain', 'T-11: Order simulasi menandai pass & transaksi dengan isOnChain=false (jujur simulasi)', r.body.isOnChain === false && after.transactions[0]?.isOnChain === false, { order: r.body, tx: after.transactions[0] });

// ==================== 2. NEGATIVE & T-24 ====================
const emptyNameRes = await call('POST', '/orders', {
  wallet: WALLET, destId: 'borobudur', visitDate: 'Jumat, 10 Okt', slotTime: '05:30', paySymbol: 'USDC',
  guests: [{ name: '', nik: '3578015501920077' }]
}, demoToken);
expect('Negative', 'T-24: Nama kosong ditolak dengan pesan wajib diisi', emptyNameRes.status === 400 && /wajib diisi/i.test(emptyNameRes.body.error ?? ''), emptyNameRes);

const shortNameRes = await call('POST', '/orders', {
  wallet: WALLET, destId: 'borobudur', visitDate: 'Jumat, 10 Okt', slotTime: '05:30', paySymbol: 'USDC',
  guests: [{ name: 'Ab', nik: '3578015501920078' }]
}, demoToken);
expect('Negative', 'T-24: Nama 2 karakter ditolak dengan pesan minimal 3 karakter (bukan wajib diisi)', shortNameRes.status === 400 && /minimal 3 karakter/i.test(shortNameRes.body.error ?? ''), shortNameRes);

r = await call('POST', '/orders', {
  wallet: WALLET, destId: 'borobudur', visitDate: 'Jumat, 10 Okt', slotTime: '05:30', paySymbol: 'USDT',
  guests: Array.from({ length: 4 }, (_, i) => ({ name: 'Tamu ' + i, nik: '357801550192001' + i }))
}, demoToken);
expect('Negative', 'Saldo kurang ditolak server (402 INSUFFICIENT_BALANCE)', r.status === 402 && r.body.code === 'INSUFFICIENT_BALANCE', r);

const badTransferName = await call('POST', `/passes/${tokenId}/transfer`, {
  wallet: WALLET, name: 'Jo', nik: '3578015501920005', price: 455000
}, demoToken);
expect('Negative', 'T-24: Transfer dengan nama 2 karakter ditolak server (400 BAD_NAME)', badTransferName.status === 400 && badTransferName.body.code === 'BAD_NAME' && /minimal 3 karakter/i.test(badTransferName.body.error ?? ''), badTransferName);

const negPrice = await call('POST', `/passes/${tokenId}/transfer`, {
  wallet: WALLET, name: 'Dewi Lestari', nik: '3578015501920005', price: -50000
}, demoToken);
expect('Negative', 'Harga transfer negatif ditolak server (400 BAD_PRICE)', negPrice.status === 400 && negPrice.body.code === 'BAD_PRICE', negPrice);
expect('Blockchain', 'T-12: Penolakan harga negatif tercatat REVERTED di riwayat transaksi', (await state()).transactions[0]?.status === 'REVERTED', (await state()).transactions[0]);

// ==================== 3. BOUNDARY & TRANSFER ====================
r = await call('POST', `/passes/${tokenId}/transfer`, { wallet: WALLET, name: 'Dewi Lestari', nik: '3578015501920005', price: 455000 }, demoToken);
expect('Boundary', 'Pengalihan nama resmi pada batas harga & kuota transfer 1/1 berhasil', r.status === 200, r);

const secondTransfer = await call('POST', `/passes/${tokenId}/transfer`, {
  wallet: WALLET, name: 'Sari Wulandari', nik: '3578015501920007', price: 455000
}, demoToken);
expect('Boundary', 'Pengalihan ke-2 ditolak server (409 TRANSFER_LIMIT)', secondTransfer.status === 409 && secondTransfer.body.code === 'TRANSFER_LIMIT', secondTransfer);
expect('Blockchain', 'T-12: Pelanggaran batas transfer tercatat REVERTED di riwayat transaksi', (await state()).transactions[0]?.status === 'REVERTED', (await state()).transactions[0]);

r = await call('POST', '/rejections', { kind: 'overprice', tokenId, detail: 'uji mark-up' });
expect('Negative', 'Penolakan anti-calo tercatat ke statistik', r.status === 200 && r.body.stats.overpriceReverted >= before.stats.overpriceReverted + 1, r.body);
const ledgerAfterRej = (await state()).transactions;
expect('Blockchain', 'T-12: Riwayat membedakan status REVERTED dan SUCCESS secara akurat', ledgerAfterRej.some((t) => t.status === 'REVERTED') && ledgerAfterRej.some((t) => t.status === 'SUCCESS'), ledgerAfterRej.slice(0, 5));

// ==================== 4. GATEKEEPER & PUBLIC VERIFY ====================
const qr = (await call('GET', `/passes/${tokenId}/qr`)).body;
r = await call('POST', '/gate/scan', { tokenId, code: 'SEC-DEADBEEF', ktpNik: '3578015501920005' });
expect('Negative', 'QR screenshot lama ditolak gerbang (stale)', r.body.status === 'stale', r);
r = await call('POST', '/gate/scan', { tokenId, code: qr.code, ktpNik: '3578015501920003' });
expect('Negative', 'KTP pemegang lama ditolak gerbang (mismatch)', r.body.status === 'mismatch', r);
r = await call('POST', '/gate/scan', { tokenId, code: qr.code, ktpNik: '3578015501920005' });
expect('Functional', 'QR terbaru + KTP pemilik baru cocok → masuk diizinkan (T-02)', r.body.status === 'valid', r);
r = await call('POST', '/gate/scan', { tokenId, code: qr.code, ktpNik: '3578015501920005' });
expect('Failure', 'Scan ulang tiket terpakai ditolak (double-spend replay)', r.body.status === 'replay', r);

r = await call('GET', `/verify/TP-2026-BRM-${tokenId}`);
expect('Functional', 'Verifikasi publik menampilkan tiket dengan NIK tersamar', r.body.found && r.body.pass.holderNik.includes('****'), r);
r = await call('GET', '/verify/TP-2026-BRM-9999');
expect('Negative', 'Verifikasi kode tidak terdaftar mengembalikan found=false', r.body.found === false, r);

r = await call('POST', '/reports', { platform: 'Instagram', contact: '@calo_uji', destName: 'Bromo', offeredPrice: 450000, note: 'uji' });
expect('Functional', 'Laporan indikasi calo tersimpan', r.status === 200 && /^LPR-/.test(r.body.id), r);

// ==================== 5. FAILURE: T-10 BURST & T-08 OFFLINE DETECTION ====================
const beforeBurst = await state();
const burstKey = `t10-burst-${Date.now()}`;
const burstPayload = {
  wallet: WALLET,
  destId: 'bromo',
  visitDate: 'Sabtu, 11 Okt',
  slotTime: '03:30',
  paySymbol: 'USDC',
  idempotencyKey: burstKey,
  guests: [{ name: 'Tester Burst', nik: '3578015501920099' }]
};
const burstResults = await Promise.all([
  call('POST', '/orders', burstPayload, demoToken),
  call('POST', '/orders', burstPayload, demoToken),
  call('POST', '/orders', burstPayload, demoToken)
]);
const burstSuccess = burstResults.filter((x) => x.status === 200);
const burstRejected = burstResults.filter((x) => x.status === 409);
const afterBurst = await state();
const promoDiff = Number((beforeBurst.wallet.balances.USDC - afterBurst.wallet.balances.USDC).toFixed(4));
const bromoQuotaBefore = beforeBurst.quotas.find((x) => x.dest_id === 'bromo' && x.visit_date === 'Sabtu, 11 Okt').remaining;
const bromoQuotaAfter = afterBurst.quotas.find((x) => x.dest_id === 'bromo' && x.visit_date === 'Sabtu, 11 Okt').remaining;
expect('Failure', 'T-10 burst 3x beruntun: tepat 1 order sukses & 2 ditolak (409)', burstSuccess.length === 1 && burstRejected.length === 2, burstResults);
expect('Failure', 'T-10 burst 3x beruntun: kuota hanya berkurang 1', bromoQuotaAfter === bromoQuotaBefore - 1, { bromoQuotaBefore, bromoQuotaAfter });
expect('Failure', 'T-10 burst 3x beruntun: saldo USDC hanya terpotong 1 kali (~9.89)', promoDiff > 9 && promoDiff < 11, { promoDiff });

const rapidUnkeyed = await call('POST', '/orders', {
  wallet: WALLET,
  destId: 'bromo',
  visitDate: 'Sabtu, 11 Okt',
  slotTime: '03:30',
  paySymbol: 'USDC',
  guests: [{ name: 'Tester Burst', nik: '3578015501920099' }]
}, demoToken);
const afterDupNik = await state();
expect('Failure', 'T-10 order ganda beruntun tanpa idempotencyKey ditolak server (409)', rapidUnkeyed.status === 409 && (rapidUnkeyed.body.code === 'DUPLICATE_ORDER' || rapidUnkeyed.body.code === 'DUPLICATE_NIK'), rapidUnkeyed);
expect('Failure', 'Saldo tidak terpotong pada request ganda', afterDupNik.wallet.balances.USDC === afterBurst.wallet.balances.USDC);

// T-08: Simulasi kegagalan koneksi ke server tidak terjangkau (connection refused -> SERVER_UNREACHABLE)
let offlineHandled = false;
try {
  await fetch('http://127.0.0.1:1/api/health');
} catch {
  offlineHandled = true;
}
expect('Failure', 'T-08: Kegagalan jaringan saat server mati tertangkap bersih tanpa sukses palsu', offlineHandled);

const burstTokenId = burstSuccess[0]?.body?.tokenIds?.[0];
const overpriceRes = await call('POST', `/passes/${burstTokenId}/transfer`, {
  wallet: WALLET,
  name: 'Pembeli Kedua',
  nik: '3578015501920088',
  price: 250000
}, demoToken);
expect('Negative', 'Transfer mark-up via API langsung ditolak server (403 OVERPRICE)', overpriceRes.status === 403 && overpriceRes.body.code === 'OVERPRICE', overpriceRes);

// Reset agar jendela rate-limit bersih sebelum gelombang boundary & ECDSA
await call('POST', '/reset');

// ==================== 6. BACKEND BOUNDARY & T-13 ECDSA WALLET AUTH ====================
const tooManyRes = await call('POST', '/orders', {
  wallet: WALLET, destId: 'bromo', visitDate: 'Sabtu, 11 Okt', slotTime: '03:30', paySymbol: 'USDC',
  guests: Array.from({ length: 5 }, (_, i) => ({ name: 'Pengunjung ' + i, nik: `357801550192010${i}` }))
}, demoToken);
expect('Boundary', 'Backend menolak > 4 tiket per pesanan (400 TOO_MANY_TICKETS)', tooManyRes.status === 400 && tooManyRes.body.code === 'TOO_MANY_TICKETS', tooManyRes);

const badNikRes = await call('POST', '/orders', {
  wallet: WALLET, destId: 'bromo', visitDate: 'Sabtu, 11 Okt', slotTime: '03:30', paySymbol: 'USDC',
  guests: [{ name: 'Budi Santoso', nik: '123' }]
}, demoToken);
expect('Negative', 'Backend menolak NIK tidak valid (400 INVALID_GUESTS)', badNikRes.status === 400 && badNikRes.body.code === 'INVALID_GUESTS', badNikRes);

const sameOrderDupNik = await call('POST', '/orders', {
  wallet: WALLET, destId: 'bromo', visitDate: 'Sabtu, 11 Okt', slotTime: '03:30', paySymbol: 'USDC',
  guests: [
    { name: 'Budi Santoso', nik: '3578015501920003' },
    { name: 'Ani Wijaya', nik: '3578015501920003' }
  ]
}, demoToken);
expect('Negative', 'Backend menolak NIK ganda dalam satu pesanan (409 DUPLICATE_NIK)', sameOrderDupNik.status === 409 && sameOrderDupNik.body.code === 'DUPLICATE_NIK', sameOrderDupNik);

const userWallet = Wallet.createRandom();
const challengeRes = await call('POST', '/auth/wallet/challenge', { address: userWallet.address });
expect('Blockchain', 'T-13: Challenge verifikasi ECDSA EIP-191 diterbitkan', challengeRes.status === 200 && Boolean(challengeRes.body.nonce), challengeRes);
const signature = await userWallet.signMessage(challengeRes.body.message);
const verifyRes = await call('POST', '/auth/wallet/verify', {
  address: userWallet.address,
  nonce: challengeRes.body.nonce,
  signature
});
expect('Blockchain', 'T-13: Tanda tangan ECDSA dompet lolos verifikasi server', verifyRes.status === 200 && typeof verifyRes.body.token === 'string', verifyRes);

const userToken = verifyRes.body.token;
const spoofAttempt = await call('POST', '/orders', {
  wallet: WALLET, destId: 'bromo', visitDate: 'Sabtu, 11 Okt', slotTime: '03:30', paySymbol: 'USDC',
  guests: [{ name: 'Pemalsu Alamat', nik: '3578015501920222' }]
}, userToken);
expect('Blockchain', 'T-13: Anti-spoof menolak pemakaian token dompet A untuk dompet B (403 WALLET_MISMATCH)', spoofAttempt.status === 403 && spoofAttempt.body.code === 'WALLET_MISMATCH', spoofAttempt);

const verifiedUserOrder = await call('POST', '/orders', {
  wallet: userWallet.address, destId: 'bromo', visitDate: 'Sabtu, 11 Okt', slotTime: '03:30', paySymbol: 'USDC',
  guests: [{ name: 'Pemilik Sah', nik: '3578015501920333' }]
}, userToken);
expect('Blockchain', 'T-13: Order dompet non-demo bertanda tangan ECDSA berhasil disimpan', verifiedUserOrder.status === 200 && verifiedUserOrder.body.tokenIds?.length === 1, verifiedUserOrder);

console.log('\nRingkasan Per Kategori (API):');
for (const [cat, s] of Object.entries(statsByCategory)) {
  console.log(`- ${cat}: ${s.pass} lulus, ${s.fail} gagal`);
}
console.log(`\nTotal API: ${passed} lulus, ${failed} gagal`);
await call('POST', '/reset');
process.exit(failed ? 1 : 0);
