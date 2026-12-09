# Dokumentasi Pengujian, Bug Report, Retest, dan Refleksi Akhir — TourPass

Dokumen ini merangkum temuan bug dari *Worksheet — Break Your Own App — TourPass*, perbaikan prioritas **P0 (Kritis)**, **P1 (Tinggi / UX Activity 4)**, dan **P2 (Blockchain)**, bukti perbandingan *Before vs After*, hasil *Retest* pada 5 kategori pengujian, serta refleksi pengembangan lanjutan.

> **Referensi Tangkapan Layar Awal (Before / Arsitektur Dasar)** tersedia di folder `docs/screenshots/`:
> - `docs/screenshots/01-explore.jpg` (Halaman Explore sebelum penonjolan Search Bar & pemisahan navigasi)
> - `docs/screenshots/02-tiket-saya.jpg` (Halaman Tiket Saya & pengalihan nama)
> - `docs/screenshots/03-pusat-anti-calo.jpg` (Pusat Anti-Calo)
> - `docs/screenshots/04-loket-petugas.jpg` (Loket Petugas sebelum dipisahkan dari bar utama pembeli)

---

## 1. Bug Report & Ringkasan Perbaikan

| ID Temuan | Prioritas | Deskripsi Masalah (Before) | Akar Masalah & Solusi (After) | Status |
| --- | --- | --- | --- | --- |
| **T-10** | **P0 Kritis** | 3 klik beruntun tanpa jeda menghasilkan 3 tiket, pemotongan kuota 3x, dan pemotongan saldo USDC 3x. | Ditambahkan `idempotencyKey` + `request_fingerprint` window 5 detik dalam transaksi SQLite `BEGIN IMMEDIATE` di `server/routes.ts` (`POST /api/orders`), serta kunci sinkron (`useRef`) di `CheckoutModal.tsx` & `ResaleModal.tsx`. | **Fixed & Verified** |
| **Validasi Backend & Dompet** | **P0 Kritis** | Aturan anti-calo belum cukup kuat di backend dan dompet non-demo belum diverifikasi tanda tangan kriptografisnya. | `server/routes.ts` & `server/security.ts` menegakkan validasi NIK, batas maks 4 tiket, anti-NIK ganda, batas harga transfer `0 <= price <= pricePaid`, batas 1x transfer, serta tantangan ECDSA EIP-191 (`challenge`/`verify`) + Bearer token HMAC. | **Fixed & Verified** |
| **T-12** | **P0 Kritis** | Data API menyimpan status `REVERTED`, namun UI menampilkan label `SUCCESS`. | Ditambahkan `normalizeTransactionStatus` & `TX_STATUS_META` di `src/data/blockchain.ts` dan pemetaan eksplisit pada `BlockchainExplorer.tsx` & `TxDetailsModal.tsx` untuk membedakan `SUCCESS`, `REVERTED`, `PENDING`, dan `FAILED`. | **Fixed & Verified** |
| **T-24** | **P1 Tinggi** | Input nama terlalu pendek (1–2 karakter) menampilkan pesan *"wajib diisi"* dan ikut menaikkan counter penolakan NIK (`nikRejected`). | `checkOrderGuests` (`src/data/antiCalo.ts`), `validateCheckoutForm`/`validateTransferForm` (`src/data/formValidation.ts`), dan `server/routes.ts` membedakan nama kosong (*"wajib diisi"*) vs nama `< 3` karakter (*"minimal 3 karakter"*), tanpa menaikkan `nikRejected` untuk error nama saja. | **Fixed & Verified** |
| **T-25** | **P1 Tinggi** | Pengisian selama `3.99` detik (`< 4` dtk) dibulatkan dengan `.toFixed(1)` menjadi `"4.0 dtk"`, membingungkan pengguna di batas `3.99` vs `4.00` detik. | `validateCheckoutForm` memakai pembandingan milidetik (`elapsedMs < 4000`) dan `Math.floor` 2 desimal (`maks. 3.99`), sehingga `3.99` tampil sebagai `"3.99 dtk dari batas minimal 4.00 dtk"` dan `4.00` lolos validasi. | **Fixed & Verified** |
| **T-08** | **P1 Tinggi** | Saat server backend mati ketika proses bayar, tombol bantuan yang muncul justru *"Isi saldo uji"* jika saldo kebetulan rendah. | `src/api/client.ts` menormalkan error jaringan / HTTP `>= 502` / non-JSON ke `ApiError(..., 'SERVER_UNREACHABLE')`; `CheckoutModal.tsx` hanya menampilkan *"Isi saldo uji"* saat `payErrorCode === 'INSUFFICIENT_BALANCE'` dan menampilkan *"Cek Koneksi"* (`/api/health`) saat `SERVER_UNREACHABLE`. | **Fixed & Verified** |
| **UX Activity 4** | **P1 Tinggi** | Search bar kurang kontras, menu pembeli & petugas gerbang tercampur di satu bar, dan label *"Buku Besar"* kurang intuitif bagi wisatawan. | Search Bar di `Hero.tsx` diperjelas kontrasnya (`border-2`, `focus-within:ring-2`); `Navbar.tsx` memisahkan navigasi pembeli dari `Mode Khusus Petugas Gerbang` (dengan banner & tombol keluar eksplisit); menu *"Buku Besar"* diubah menjadi **"Riwayat & Transparansi"**. | **Fixed & Verified** |
| **T-11** | **P2 Menengah** | Hash transaksi dari prototype simulasi ditautkan/tampak seolah-olah terverifikasi di PolygonScan Amoy padahal tidak ditemukan di testnet. | Transaksi simulasi ditandai `isOnChain: false`; UI (`TxDetailsModal`, `BlockchainExplorer`, `ConservationAnalytics`, `CheckoutModal`, `SmartPassTicket`, `WalletModal`) memberi badge **`Simulasi Lokal (Off-Chain)`**, menonaktifkan tautan PolygonScan untuk hash simulasi, dan menyediakan panduan deployment di `docs/DEPLOYMENT_POLYGON_AMOY.md`. | **Clarified (Simulation Mode)** |
| **T-13** | **P2 Menengah** | Dompet demo tidak memiliki tanda tangan MetaMask asli pada jaringan Polygon Amoy. | Sisi aplikasi & server kini mendukung MetaMask asli + EIP-191 ECDSA signature (`verifyTyped`/personal_sign) via `ethers`; pengujian end-to-end dengan ekstensi browser MetaMask & gas `POL` testnet tetap menjadi langkah lanjut saat kontrak live. | **Backend Auth Ready / Wallet Extension Manual** |

---

## 2. Bukti Sebelum & Sesudah Perbaikan (Before vs After)

| Area Perubahan | Kondisi Sebelum (Before) | Kondisi Sesudah (After) | Lokasi Kode Terkait |
| --- | --- | --- | --- |
| **Pemesanan Ganda (T-10)** | 3 POST beruntun memproses 3 mint, 3 potong saldo USDC, dan 3 pengurangan kuota. | Hanya 1 request pertama sukses (`200`), 2 sisanya ditolak `409 Conflict` (`DUPLICATE_ORDER` / `DUPLICATE_NIK`). | `server/routes.ts`, `src/components/CheckoutModal.tsx` |
| **Status Transaksi (T-12)** | Baris transaksi `REVERTED` di UI tetap dirender hijau `SUCCESS`. | Status dinormalisasi dan dirender sesuai nilai asli (`REVERTED` merah mawar, `PENDING` kuning, `FAILED` merah, `SUCCESS` hijau). | `src/data/blockchain.ts`, `src/components/BlockchainExplorer.tsx`, `src/components/TxDetailsModal.tsx` |
| **Validasi Nama & Waktu (T-24, T-25)** | Nama 2 huruf memicu pesan *"wajib diisi"* dan error `nikRejected`; `3.99s` dibulatkan menjadi `"4.0 dtk"`. | Nama 2 huruf memicu *"minimal 3 karakter"*; `3.99s` memicu `"3.99 dtk dari batas minimal 4.00 dtk"`; `4.00s` diterima. | `src/data/antiCalo.ts`, `src/data/formValidation.ts`, `server/routes.ts` |
| **Server Offline (T-08)** | Kegagalan jaringan tidak dibedakan dari kurang saldo sehingga tombol *"Isi saldo uji"* tetap tampil. | Muncul pesan koneksi + tombol **"Cek Koneksi"** ke `/api/health`; tombol top-up hanya muncul saat error `INSUFFICIENT_BALANCE`. | `src/api/client.ts`, `src/components/CheckoutModal.tsx` |
| **UX Activity 4 & Simulasi Blockchain (T-11)** | Search bar samar, tab `Loket Petugas` sejajar menu pembeli, label `Buku Besar`, serta klaim `On-Chain` pada data simulasi. | Search bar ber-kontras tinggi, navigasi pembeli hanya `Explore · Tiket Saya · Anti-Calo · Riwayat & Transparansi`, petugas terpisah di banner/footer khusus, dan mode simulasi diberi badge `Simulasi Lokal`. | `src/components/Hero.tsx`, `src/components/Navbar.tsx`, `src/components/BlockchainExplorer.tsx`, `src/components/ConservationAnalytics.tsx`, `src/components/TxDetailsModal.tsx` |

---

## 3. Hasil Retest Lintas 5 Kategori Pengujian

Pengujian regresi dijalankan melalui skrip otomatis `npm run test:regression` (`npm run test:forms` + `npm run test:api`) terhadap build terbaru dan server Express + SQLite yang berjalan pada `http://localhost:3000`.

### Ringkasan Eksekusi Otomatis

- **`npm run lint` (`tsc --noEmit`)**: Lulus (0 error).
- **`npm run build` (`vite build`)**: Lulus (kompilasi produksi bersih).
- **`npm run test:forms` (Frontend & Status Logic)**: **25 / 25 lulus (0 gagal)**.
- **`npm run test:api` (Backend API, Database, Security & ECDSA)**: **40 / 40 lulus (0 gagal)**.
- **Total Asersi Otomatis**: **65 / 65 lulus (0 gagal)**.

### Pemetaan Hasil Per Kategori

| Kategori | Skenario Utama yang Diuji Ulang | Hasil Retest | Catatan |
| --- | --- | --- | --- |
| **1. Functional Testing** | Pemesanan normal `T-01` (saldo, kuota, harga server-side), scan gerbang `T-02` (QR dinamis + KTP pemilik baru), verifikasi publik NIK tersamar, laporan calo. | **Pass** (3 frontend + 8 API) | Semua alur utama berfungsi dan persisten di SQLite. |
| **2. Negative Testing** | `T-24` (nama kosong vs nama 2 karakter pada checkout & transfer), NIK tidak valid/provinsi salah/duplikat, tanpa verifikasi manusia, order tanpa token (`401`), mark-up transfer (`403 OVERPRICE`), harga negatif (`400 BAD_PRICE`), 500 simulasi bot. | **Pass** (13 frontend + 14 API) | Pesan error spesifik dan tidak salah mengklasifikasikan error nama ke `nikRejected`. |
| **3. Boundary Testing** | `T-25` (`3.99 dtk` ditolak menampilkan `3.99` vs `4.00 dtk` diterima), tepat `4` tiket diterima vs `5` tiket ditolak (`TOO_MANY_TICKETS`), harga pengalihan tepat batas vs `+Rp 1`, batas transfer `1/1` vs pengalihan ke-2 (`409`). | **Pass** (7 frontend + 3 API) | Nilai batas bawah dan batas atas berperilaku presisi. |
| **4. Failure Testing** | `T-10` burst 3x beruntun dengan `idempotencyKey` sama & request ganda tanpa key (`409`, kuota & saldo hanya terpotong 1x), `T-08` kegagalan koneksi server offline (`SERVER_UNREACHABLE` tanpa sukses palsu & tanpa tawaran top-up), double-spend scan replay gerbang. | **Pass** (7 API) | Transaksi atomik SQLite (`BEGIN IMMEDIATE`) mencegah kondisi balap (*race condition*). |
| **5. Blockchain Testing** | `T-11` penandaan jujur `isOnChain: false` pada simulasi lokal (tanpa tautan PolygonScan palsu), `T-12` pemetaan status `REVERTED` vs `SUCCESS` vs `PENDING` vs `FAILED`, `T-13` challenge-verify tanda tangan ECDSA EIP-191 & anti-spoof (`403 WALLET_MISMATCH`). | **Pass (Simulasi & Auth) / Blocked untuk On-Chain Live** (1 frontend + 8 API) | Verifikasi kontrak live di `amoy.polygonscan.com` dan penandatanganan manual lewat popup MetaMask berstatus **Blocked (Menunggu Deployment Testnet)** sesuai panduan `docs/DEPLOYMENT_POLYGON_AMOY.md`. |

---

## 4. Refleksi & Rencana Pengembangan Lanjutan

1. **Integritas Data Harus Berada di Server/Kontrak, Bukan Sekadar UI**
   Temuan `T-10` membuktikan bahwa menonaktifkan tombol di browser saja tidak cukup untuk menghentikan skrip otomatis atau *double-click* cepat. Penguncian idempotensi dan validasi anti-calo di lapisan transaksi backend (`BEGIN IMMEDIATE`) menutup celah manipulasi langsung ke endpoint.
2. **Kejujuran Status & UX Menentukan Kepercayaan Pengguna**
   Memperbaiki pemetaan `REVERTED` (`T-12`), membedakan pesan nama pendek (`T-24`) dan batas waktu `3.99` detik (`T-25`), memisahkan menu pembeli vs petugas (`Activity 4`), serta menolak melabeli transaksi SQLite lokal sebagai `On-Chain` (`T-11`) mencegah pengguna maupun penguji menarik kesimpulan yang keliru.
3. **Langkah Lanjutan Menuju Production / Live Testnet**
   - Men-deploy `contracts/TourPassNFT.sol` ke **Polygon Amoy (Chain ID `80002`)** mengikuti `docs/DEPLOYMENT_POLYGON_AMOY.md` dan mengisi `VITE_TOURPASS_CONTRACT_ADDRESS`.
   - Menguji end-to-end pemanggilan `mintPass()` / `resalePass()` memakai MetaMask nyata pada browser dengan `POL` testnet serta memverifikasi hash aktual di PolygonScan Amoy.
   - Menambahkan tangkapan layar terbaru pasca-perbaikan dari browser langsung ke `docs/screenshots/` saat sesi presentasi/demo berlangsung.
