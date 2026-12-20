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
| Blockchain | Solidity 0.8.24 `TourPassNFTV2` (ERC-721 + ERC-2981, OpenZeppelin 5.2), MockUSDC ERC-20, Hardhat, ethers v6, MetaMask, Polygon Amoy |

> Secara default aplikasi berjalan dalam **mode demo**: transaksi dicatat di simulasi lokal (SQLite) dengan status `isOnChain: false`.
> Aktifkan **mode on-chain** (lihat di bawah) agar checkout lewat MetaMask membayar mUSDC dan mencetak tiket ERC-721 sungguhan di Polygon Amoy.

## Mode on-chain (Polygon Amoy)

Saat `VITE_TOURPASS_MODE=onchain` dan dompet MetaMask terhubung, checkout berjalan seperti ini:

1. Server membuat **komitmen identitas** (`bytes32`) dari NIK dengan salt rahasia (`NIK_SALT`). NIK tidak pernah dikirim ke blockchain.
2. Browser membaca harga & kuota slot dari kontrak, lalu meminta `approve()` MockUSDC sebesar total persis.
3. Browser memanggil `mintPasses()`; kontrak menarik mUSDC ke treasury konservasi dan mencetak 1–4 NFT.
4. Setelah receipt sukses, server memverifikasi receipt di RPC Amoy (status sukses, dikirim dompet pembeli ke kontrak TourPass, jumlah event `PassMinted` = jumlah pengunjung), lalu mencatat pesanan. Hash yang sama tidak bisa dipakai dua kali.

Langkah penyiapan (sekali, oleh admin):

```bash
cd blockchain && npm install && cp .env.example .env   # isi DEPLOYER_PRIVATE_KEY dompet testnet khusus
npm test                                              # uji kontrak
npm run deploy:amoy                                   # catat MOCK_USDC_ADDRESS & TOURPASS_CONTRACT_ADDRESS ke blockchain/.env
npm run slots:amoy                                    # buka slot kunjungan dari blockchain/slots.json
FAUCET_TO=0xDompetPenguji npm run faucet:amoy         # kirim mUSDC uji ke dompet penguji
```

Lalu isi `.env` di root (lihat `.env.example`): `VITE_TOURPASS_MODE=onchain`, `VITE_TOURPASS_CONTRACT_ADDRESS`, `VITE_TOURPASS_MOCK_USDC_ADDRESS`, dan `NIK_SALT`. Penguji butuh sedikit POL uji (faucet Polygon Amoy) untuk gas.
Jika data destinasi/tanggal/harga berubah, jalankan `npm run onchain:slots` lalu `npm run slots:amoy` lagi.

Setelah tiket terbit, alur lain juga berjalan di kontrak (semua diverifikasi server dari receipt Amoy, dan setiap hash hanya bisa dipakai sekali):

| Alur | Di aplikasi | Di smart contract |
| --- | --- | --- |
| Penukaran di loket | Server cek QR dinamis + KTP, lalu memberi izin sekali pakai (5 menit) | Dompet petugas memanggil `redeemTicket`; server baru menandai tiket terpakai setelah event `PassRedeemed` |
| Pengalihan nama (gratis) | Modal Alihkan → "Alihkan nama", opsional ke dompet lain | `transferName` dengan komitmen NIK penerima; NFT pindah ke dompet tujuan |
| Jual-ulang resmi | Modal Alihkan → "Jual-ulang resmi"; pembeli memakai **Bursa Jual-Ulang Resmi** di tab Tiket Saya | `listForResale` (maks. harga beli asli), `cancelResale`, `buyResale` (95% ke penjual, 5% dana konservasi) |

Tiket on-chain tidak bisa lagi ditukar, dialihkan, atau dijual lewat jalur simulasi. Dompet petugas loket harus diizinkan dulu oleh admin:

```bash
GATEKEEPER_ADDRESS=0xDompetPetugas SLOT_DESTINATIONS=bromo npm --prefix blockchain run gatekeeper:amoy
```

Mode on-chain membutuhkan backend Express (tidak aktif pada `build:static`). MockUSDC adalah token uji tanpa nilai uang, dan kontrak belum diaudit.

## Menjalankan

Butuh **Node.js 22.13 atau lebih baru** (disarankan Node 24).

```bash
npm install
npm run dev
```

Buka http://localhost:3000. Database `data/tourpass.db` dibuat otomatis saat pertama jalan.

Peta Google Maps bersifat opsional: salin `.env.example` menjadi `.env` lalu isi `VITE_GOOGLE_MAPS_API_KEY`. Tanpa key, peta memakai Leaflet dengan OpenStreetMap (jalan) dan citra satelit Esri.

### Perintah lain

| Perintah | Fungsi |
| --- | --- |
| `npm run test:forms` | Uji 25 skenario validasi form & status frontend (tanpa server) |
| `npm run test:api` | Uji 40 skenario API, idempotency, anti-calo & ECDSA auth (server harus menyala) |
| `npm run test:regression` | Jalankan seluruh uji regresi frontend + API (65 skenario lintas 5 kategori) |
| `npm run lint` | Pemeriksaan TypeScript |
| `npm run test:contracts` | Uji smart contract Hardhat di `blockchain/` (butuh `npm install` di folder itu) |
| `npm run onchain:slots` | Ekspor slot kunjungan aplikasi ke `blockchain/slots.json` untuk kontrak |
| `npm run build:static` | Build versi statis dengan data di browser (untuk hosting seperti Vercel) |

## Struktur folder

| Folder / file | Isi |
| --- | --- |
| `contracts/` | Rancangan awal `TourPassNFT.sol` (ditampilkan di tab Kode Smart Contract) |
| `blockchain/` | Workspace Hardhat: `TourPassNFTV2.sol`, `MockUSDC.sol`, tes, skrip deploy/slot/faucet Polygon Amoy |
| `src/components/` | Komponen UI React |
| `src/data/` | Data destinasi, aturan anti-calo, validasi form, stablecoin, data blockchain demo |
| `src/utils/tourPassOnchain.ts` | Integrasi MetaMask: baca slot, approve mUSDC, `mintPasses`, baca event `PassMinted` |
| `src/api/` | Klien API dan backend versi browser |
| `server/` | Backend Express: rute API, database SQLite, QR HMAC, ECDSA auth, rate limiter |
| `scripts/` | Uji otomatis (form, API, dan regresi) |
| `docs/` | Laporan bug & hasil retest, panduan deploy Polygon Amoy, serta tangkapan layar |
| `plan.md` | Rencana dan dokumentasi teknis |
