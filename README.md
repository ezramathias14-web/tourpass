# TourPass — Sistem Tiket Wisata Resmi Anti-Calo Berbasis Blockchain

TourPass adalah aplikasi tiket wisata resmi untuk taman nasional dan cagar budaya. Setiap tiket dicetak sebagai NFT (ERC-721) yang terikat ke NIK pemegangnya, sehingga tiket tidak bisa diborong bot, dijual di atas harga resmi, atau dipakai dua kali.

Proyek mata kuliah **Basic Blockchain Programming**.

![Halaman utama](docs/screenshots/01-explore.jpg)

## Fitur utama

- **Checkout anti-bot**: validasi NIK (16 digit, kode provinsi, tanggal lahir), 1 NIK = 1 tiket per kunjungan, maksimal 4 tiket per transaksi, verifikasi manusia tekan-tahan, dan deteksi form yang diisi terlalu cepat.
- **Pembayaran stablecoin**: IDRX, USDC, atau USDT, dengan biaya gas ditanggung paymaster.
- **E-tiket terikat NIK** dengan QR dinamis (HMAC-SHA256) yang berganti setiap 15 detik.
- **Pengalihan nama resmi**: harga maksimal sama dengan harga beli, hanya 1 kali.
- **Loket Petugas**: pindai QR + cocokkan KTP; menolak tiket palsu, screenshot QR, KTP tidak cocok, dan tiket yang dipakai 2x.
- **Pusat Anti-Calo**: statistik penolakan, cek keaslian tiket, simulasi serangan bot, dan lapor calo.
- **Riwayat & Transparansi**: pemantauan transaksi (SUCCESS/REVERTED/PENDING/FAILED), kode smart contract `TourPassNFT.sol`, status RPC Polygon Amoy, dan alokasi dana konservasi.

## Teknologi

| Lapisan | Teknologi |
| --- | --- |
| Frontend | React 19, Vite, TypeScript, Tailwind CSS, motion, recharts, ethers |
| Backend | Node.js 24, Express |
| Database | SQLite bawaan Node (`node:sqlite`) |
| Blockchain (rancangan) | Solidity ERC-721 + ERC-2981, stablecoin ERC-20, paymaster ERC-4337, Polygon Amoy |

> Versi demo mencatat transaksi pada simulasi lokal (SQLite) dengan status `isOnChain: false`; lihat `docs/DEPLOYMENT_POLYGON_AMOY.md` untuk deployment testnet lanjutan.

## Menjalankan

Butuh **Node.js 22.13 atau lebih baru** (disarankan Node 24).

```bash
npm install
npm run dev
```

Buka http://localhost:3000. Database `data/tourpass.db` dibuat otomatis saat pertama jalan.

Peta Google Maps bersifat opsional: salin `.env.example` menjadi `.env` lalu isi `VITE_GOOGLE_MAPS_API_KEY`. Tanpa key, peta memakai mode ilustrasi.

### Perintah lain

| Perintah | Fungsi |
| --- | --- |
| `npm run test:forms` | Uji 25 skenario validasi form & status frontend (tanpa server) |
| `npm run test:api` | Uji 40 skenario API, idempotency, anti-calo & ECDSA auth (server harus menyala) |
| `npm run test:regression` | Jalankan seluruh uji regresi frontend + API (65 skenario lintas 5 kategori) |
| `npm run lint` | Pemeriksaan TypeScript |
| `npm run build:static` | Build versi statis dengan data di browser (untuk hosting seperti Vercel) |

## Struktur folder

| Folder / file | Isi |
| --- | --- |
| `contracts/` | Smart contract Solidity `TourPassNFT.sol` (ERC-721 + aturan anti-calo + pembayaran stablecoin) |
| `src/components/` | Komponen UI React |
| `src/data/` | Data destinasi, aturan anti-calo, validasi form, stablecoin, data blockchain demo |
| `src/api/` | Klien API dan backend versi browser |
| `server/` | Backend Express: rute API, database SQLite, QR HMAC, ECDSA auth, rate limiter |
| `scripts/` | Uji otomatis (form, API, dan regresi) |
| `docs/` | Laporan bug & hasil retest, panduan deploy Polygon Amoy, serta tangkapan layar |
| `plan.md` | Rencana dan dokumentasi teknis |
