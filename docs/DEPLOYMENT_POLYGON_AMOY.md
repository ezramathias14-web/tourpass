# Panduan Deployment Lanjutan Smart Contract `TourPassNFT` ke Polygon Amoy Testnet

Dokumen ini disiapkan sebagai panduan pengembangan lanjutan apabila prototype TourPass ingin dihubungkan ke smart contract sungguhan di jaringan **Polygon Amoy Testnet (Chain ID: `80002`)**.

> **Status Prototype Saat Ini**: Aplikasi demo belum men-deploy smart contract ke Polygon Amoy (`VITE_TOURPASS_CONTRACT_ADDRESS` kosong). Seluruh pencetakan dan pengalihan tiket pada mode demo berjalan di **simulasi lokal (Express + SQLite)** dengan status `isOnChain: false` sehingga hash simulasi tidak ditautkan ke PolygonScan Amoy.

---

## 1. Spesifikasi Jaringan & Kontrak

| Parameter | Nilai |
| --- | --- |
| Nama Jaringan | Polygon Amoy Testnet |
| Chain ID | `80002` (`0x13882`) |
| RPC URL Publik | `https://rpc-amoy.polygon.technology` |
| Block Explorer | `https://amoy.polygonscan.com` |
| Mata Uang Gas | Testnet `POL` (sebelumnya MATIC) |
| File Kontrak | `contracts/TourPassNFT.sol` |
| Versi Solidity | `^0.8.20` (dengan `@openzeppelin/contracts` v5) |
| Parameter Constructor | `address _treasury` (alamat multi-sig/rekening konservasi balai) |

---

## 2. Prasyarat Sebelum Deployment

1. **Dompet Testnet (MetaMask / EVM Wallet)**
   - Gunakan alamat khusus pengujian/testnet (jangan pernah memakai seed phrase atau private key dompet aset utama).
   - Isi saldo gas testnet `POL` melalui faucet resmi Polygon Amoy (Polygon Faucet / Alchemy Faucet).
2. **Alamat Treasury Konservasi**
   - Siapkan alamat `_treasury` untuk menerima pembayaran & royalti 5% (`ROYALTY_BPS = 500`).
3. **Konfigurasi Environment**
   - Salin `.env.example` menjadi `.env`.
   - Jangan pernah menyimpan private key ke dalam repositori Git atau kode frontend.

---

## 3. Opsi Deployment

### Opsi A — Menggunakan Remix IDE (Paling Cepat untuk Demo Kuliah)

1. Buka [Remix IDE](https://remix.ethereum.org/) dan unggah file `contracts/TourPassNFT.sol`.
2. Pada tab **Solidity Compiler**:
   - Pilih compiler `0.8.20` (atau kompatibel `^0.8.20`).
   - Aktifkan optimization (misal `200` runs) lalu klik **Compile TourPassNFT.sol**.
3. Pada tab **Deploy & Run Transactions**:
   - Ubah Environment menjadi **Injected Provider - MetaMask** dan pastikan MetaMask aktif di jaringan **Polygon Amoy (Chain ID 80002)**.
   - Isi argumen constructor `_treasury` (misalnya `0x3D92C18e5D71C8F01bA4172449F3087Db5eE1234` atau alamat treasury uji).
   - Klik **Deploy** dan konfirmasi transaksi di MetaMask.
4. Setelah transaksi terkonfirmasi:
   - Salin alamat kontrak hasil deploy.
   - Daftarkan stablecoin testnet (ERC-20 uji) melalui `setAcceptedStablecoin(tokenAddress, true)` dan petugas gerbang melalui `setGatekeeper(rangerAddress, true)`.

### Opsi B — Menggunakan Hardhat / Foundry (Untuk CI & Verifikasi Terotomasi)

1. Inisialisasi proyek Hardhat/Foundry terpisah atau tambahkan ke repositori pengembangan.
2. Konfigurasikan jaringan `amoy` dengan RPC `https://rpc-amoy.polygon.technology`, Chain ID `80002`, dan baca `DEPLOYER_PRIVATE_KEY` hanya dari variabel lingkungan lokal (tidak di-commit).
3. Jalankan skrip deployment untuk mengirim `TourPassNFT(_treasury)` ke Polygon Amoy, lalu verifikasi source code kontrak di PolygonScan Amoy (`npx hardhat verify --network amoy <CONTRACT_ADDRESS> <TREASURY_ADDRESS>`).

---

## 4. Menghubungkan Aplikasi Frontend TourPass ke Kontrak Ter-deploy

Setelah `TourPassNFT.sol` berhasil di-deploy ke Polygon Amoy:

1. Buka file `.env` di root proyek dan isi alamat kontrak hasil deploy:
   ```env
   VITE_TOURPASS_CONTRACT_ADDRESS="0xALAMAT_KONTRAK_POLYGON_AMOY_ANDA"
   ```
2. Restart server aplikasi (`npm run dev` atau rebuild `npm run build`).
3. Efek otomatis pada UI TourPass:
   - Header **Riwayat & Transparansi** dan **WalletModal** akan menampilkan tautan langsung ke alamat kontrak di `https://amoy.polygonscan.com/address/<CONTRACT_ADDRESS>`.
   - Halaman **Alokasi Konservasi** beralih dari badge simulasi ke label `On-Chain` untuk transaksi yang memiliki bukti transaksi on-chain (`isOnChain: true`).
   - Tautan PolygonScan per transaksi di **Rincian Riwayat & Transaksi** tetap hanya aktif untuk hash yang benar-benar terkonfirmasi on-chain (hash simulasi lokal tetap ditandai `Simulasi Lokal`).

---

## 5. Daftar Uji Pasca-Deployment (Untuk T-11 & T-13)

Setelah kontrak live di Polygon Amoy dan dompet MetaMask testnet memiliki saldo POL + stablecoin uji:

1. Hubungkan MetaMask pada jaringan Polygon Amoy (`80002`) dan selesaikan verifikasi tanda tangan **EIP-191** di backend (`T-13`).
2. Lakukan pembelian tiket uji sehingga hash transaksi tersiar ke mempool Polygon Amoy (`T-11`).
3. Verifikasi via tombol **Cek di RPC Amoy** di modal rincian transaksi hingga status mengembalikan `Terverifikasi ON-CHAIN di Polygon Amoy`, lalu cocokkan alamat, nominal, blok, dan status di `https://amoy.polygonscan.com`.
4. Uji penolakan tanda tangan di MetaMask (reject signature) dan pastikan aplikasi menampilkan status batal/gagal tanpa menganggap tiket berhasil dicetak.
