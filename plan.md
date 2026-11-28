# plan.md — TourPass: Tiket Wisata Resmi Anti-Calo

Dokumen ini mengikuti alur kerja:
**1. Pilih framework → 2. Detail aplikasi → (screenshot UI) → 3. plan.md → 4. Eksekusi frontend.**

---

## 1. Pilihan Framework

**React.js (React 19 + Vite + TypeScript)**, bukan Next.js.

| Pertimbangan | React + Vite | Next.js |
|---|---|---|
| Sifat aplikasi | SPA interaktif, semua simulasi berjalan di browser | Unggul untuk SEO/SSR, tidak dibutuhkan di sini |
| Backend | Cukup Express kecil (`server.ts`) untuk health check & hosting | API routes tidak dipakai |
| Kecepatan dev | HMR Vite instan | Lebih berat untuk prototipe |
| Kondisi proyek | Sudah dibangun di React + Vite | Perlu migrasi |

Pustaka pendukung: Tailwind CSS v4, `motion` (animasi tab), `lucide-react` (ikon), `recharts` (grafik dana konservasi), `@vis.gl/react-google-maps` (peta).

---

## 2. Detail Aplikasi

### Masalah
Tiket destinasi populer (Bromo, Borobudur, Komodo, Raja Ampat) diborong calo memakai bot, dijual ulang 2–3x harga resmi, dan tiket palsu/tangkapan layar beredar di media sosial.

### Solusi
TourPass: platform tiket resmi taman nasional & cagar budaya yang **mengikat setiap tiket ke NIK pemegangnya** dan memblokir praktik calo di setiap tahap — pemesanan, pengalihan, sampai gerbang masuk. Tiket dicetak sebagai NFT ERC-721 (simulasi Polygon Amoy) sehingga aturan dijalankan oleh smart contract.

### Pengguna
| Peran | Kebutuhan |
|---|---|
| Wisatawan | Pesan tiket harga resmi, simpan e-tiket QR, alihkan tiket jika berhalangan |
| Petugas gerbang (ranger) | Memindai QR, mencocokkan KTP, menolak tiket calo |
| Balai pengelola | Memantau statistik percaloan & laporan masyarakat |

### Aturan Anti-Calo (sumber tunggal: `src/data/antiCalo.ts`)
| Aturan | Nilai | Dijalankan di |
|---|---|---|
| Tiket per transaksi | maks. 4 | Checkout, kontrak |
| Tiket per NIK per destinasi & tanggal | 1 | Checkout, pengalihan, kontrak |
| Validasi NIK | 16 digit, kode provinsi, tanggal lahir | Checkout, pengalihan |
| Verifikasi manusia | tekan & tahan 1,5 dtk | Checkout |
| Deteksi bot | form terisi < 4 dtk ditolak | Checkout |
| Harga pengalihan | maks. harga beli (0% mark-up) | Pengalihan, kontrak |
| Jumlah pengalihan | maks. 1x per tiket | Pengalihan, kontrak |
| QR dinamis | hash berganti tiap 15 dtk | E-tiket, gerbang |
| Cocokkan KTP fisik | NIK beda = ditolak | Gerbang |

### Fitur per Halaman
1. **Explore** — hero "Tiket asli, harga asli, tanpa calo", banner jaminan anti-calo, peta Nusantara, katalog destinasi & kuota.
2. **Checkout** — data pemesan, identitas per pengunjung (nama + NIK), verifikasi bukan bot, bayar dengan **stablecoin** (IDRX / USDC / USDT) lewat `approve()` + `mintPass()` atau QR EIP-681, gas disponsori Paymaster, tiket NFT terbit.
3. **Tiket Saya** — e-tiket terikat NIK (NIK disamarkan), QR dinamis, layar penuh gerbang, **Alihkan Nama Tiket** (≤ harga beli, 1x).
4. **Pusat Anti-Calo** — statistik penolakan live, 6 lapis perlindungan, cek keaslian tiket, simulasi serangan bot (500 permintaan), form lapor calo.
5. **Loket Petugas** — simulator pemindai dengan 4 skenario: tiket sah, sudah dipakai, screenshot QR, KTP tidak cocok.
6. **Buku Besar** — blok & transaksi (mint, redeem, transferName, revert mark-up), kode smart contract `TourPassNFT.sol`.

---

## Screenshot UI

| Explore | Tiket Saya |
|---|---|
| ![Explore](docs/screenshots/01-explore.jpg) | ![Tiket Saya](docs/screenshots/02-tiket-saya.jpg) |

| Pusat Anti-Calo | Loket Petugas |
|---|---|
| ![Pusat Anti-Calo](docs/screenshots/03-pusat-anti-calo.jpg) | ![Loket Petugas](docs/screenshots/04-loket-petugas.jpg) |

### Sistem desain
- Warna: kanvas `#F8F6F0`, hijau hutan `#1B382B` / `#244436`, aksen terakota `#D96549`, merah (`rose`) untuk penolakan, amber untuk peringatan.
- Huruf: Fraunces (judul), Plus Jakarta Sans (teks), JetBrains Mono (kode tiket, NIK, hash).
- Responsif: navigasi penuh di ≥1280px; di bawahnya baris tab yang bisa digeser.

---

## 3. Arsitektur Frontend

```
src/
├─ App.tsx                    # state global: tab, tiket, buku besar, statistik & laporan anti-calo
├─ data/
│  ├─ antiCalo.ts             # aturan, validasi NIK, cek pesanan, statistik awal, laporan
│  ├─ stablecoins.ts          # IDRX/USDC/USDT, kurs simulasi, saldo awal & faucet
│  ├─ destinations.ts         # destinasi + tipe SmartPass (holderNik, transferCount)
│  └─ blockchain.ts           # blok, transaksi, kode TourPassNFT.sol
├─ components/
│  ├─ Hero.tsx, Navbar.tsx, DemoPresentationBar.tsx
│  ├─ CheckoutModal.tsx       # validasi NIK + verifikasi manusia + deteksi bot
│  ├─ SmartPassTicket.tsx     # e-tiket terikat NIK, QR dinamis
│  ├─ ResaleModal.tsx         # pengalihan nama resmi (≤ harga beli, 1x)
│  ├─ AntiCaloCenter.tsx      # halaman Pusat Anti-Calo
│  ├─ GatekeeperScanner.tsx   # simulator gerbang (4 skenario)
│  └─ BlockchainExplorer.tsx, ArchipelagoMap.tsx, ... 
└─ utils/ qr.ts, sound.ts
```

Alur data: semua state tinggal di `App.tsx` dan diturunkan lewat props. Komponen melapor penolakan lewat callback (`onBlocked`, `onOverpriceBlocked`, `onRejectFraud`, `onBotsBlocked`) yang menaikkan `antiCaloStats`, sehingga angka di Pusat Anti-Calo selalu mencerminkan kejadian nyata di aplikasi.

---

## 4. Eksekusi Frontend

### Status
- [x] Aturan anti-calo terpusat (`antiCalo.ts`)
- [x] Checkout: validasi NIK, batas 4 tiket, 1 NIK = 1 tiket, verifikasi manusia, deteksi bot
- [x] Pengalihan nama resmi tanpa mark-up, maks. 1x, transaksi revert tercatat
- [x] E-tiket terikat NIK (NIK disamarkan)
- [x] Halaman Pusat Anti-Calo (statistik, cek tiket, simulasi bot, lapor calo)
- [x] Skenario gerbang "KTP Tidak Cocok"
- [x] Smart contract diperbarui (0% mark-up, `nikHasPass`, `transferName`)
- [x] Pembayaran stablecoin (IDRX, USDC, USDT): cek saldo, faucet uji, approve + mintPass, saldo terpotong, tercatat di buku besar
- [x] Kontrak menerima ERC-20 (`acceptedStablecoin`, `SafeERC20.safeTransferFrom` ke treasury konservasi)
- [x] Navbar responsif tanpa scroll horizontal
- [x] Type check lolos, semua alur diuji di browser

### Pengembangan berikutnya
- [ ] Antrean virtual (waiting room) saat kuota hampir habis
- [ ] Simpan tiket & laporan ke backend/DB (sekarang hanya state di browser, hilang saat reload)
- [ ] Verifikasi NIK ke layanan Dukcapil / e-KTP (sekarang hanya validasi struktur)
- [ ] Deploy kontrak sungguhan ke Polygon Amoy & hubungkan dompet asli (wagmi/viem)
- [ ] Kurs USDC/USDT dari oracle (sekarang kurs tetap Rp 16.250)

### Menjalankan
```bash
npm install
npm run dev      # http://localhost:3000
npm run lint     # tsc --noEmit
```

### Skenario demo presentasi
1. **Pesan Tiket Anti-Bot** → klik "Lanjut" tanpa verifikasi (ditolak) → isi NIK salah (ditolak) → tahan tombol verifikasi → bayar.
2. Pesan lagi destinasi & tanggal sama dengan NIK yang sama → ditolak "NIK sudah memegang tiket".
3. **Tiket Saya** → Alihkan Nama Tiket dengan harga di atas harga beli → DITOLAK; harga normal → berhasil, tiket terkunci.
4. **Loket Petugas** → skenario 4 "KTP Tidak Cocok".
5. **Pusat Anti-Calo** → cek kode `TP-2026-BRM-1042`, jalankan simulasi serangan bot, kirim laporan calo; lihat statistik bertambah.

---

## 5. Backend

### Pilihan teknologi
- **Express 4** (sudah dipakai `server.ts`, sekaligus menyajikan Vite di mode dev) → semua endpoint di bawah `/api`.
- **SQLite bawaan Node 24 (`node:sqlite`)** → tanpa paket native tambahan, file database `data/tourpass.db` dibuat & diisi data awal otomatis.
- **Semua validasi form dijalankan di frontend** (`src/data/formValidation.ts`): NIK, NIK ganda, 1 NIK = 1 tiket, maks. 4 tiket, verifikasi manusia, form terlalu cepat, harga & batas pengalihan, laporan calo.
- **Server hanya menyimpan data** yang sudah lolos validasi form, plus menjaga integritas data: harga dihitung dari data destinasi, saldo & kuota cukup, pemilik tiket, dan status tiket.

### Pembagian tugas frontend & server
| Di frontend (form) | Di server (data & gerbang) |
|---|---|
| Validasi nama & NIK, NIK ganda, 1 NIK = 1 tiket | Simpan pesanan, potong saldo stablecoin & kuota |
| Maks. 4 tiket, verifikasi manusia, form < 4 dtk | Harga dihitung dari data destinasi |
| Pengalihan ≤ harga beli & maks. 1x | Simpan pengalihan nama (pemilik & status tiket dicek) |
| Validasi laporan calo & kode tiket | Kode QR HMAC 15 dtk & pemindaian gerbang (KTP, double-spend) |
| Mencatat setiap penolakan ke `POST /api/rejections` | Statistik penolakan & transaksi REVERTED di buku besar |

**Keterbatasan:** karena validasi form hanya di browser, bot yang menembak `POST /api/orders` langsung tidak melewati validasi tersebut. Selain itu, cek "1 NIK = 1 tiket" hanya melihat tiket di dompet pengguna sendiri. Untuk produksi, validasi yang sama perlu dijalankan ulang di server.

### Skema database
| Tabel | Isi |
|---|---|
| `wallets` | saldo MATIC, IDRX, USDC, USDT per alamat dompet |
| `quotas` | sisa kuota per destinasi per tanggal kunjungan |
| `orders` | pesanan: dompet, destinasi, tanggal, stablecoin & jumlah, IP |
| `passes` | tiket NFT: pemegang, NIK, status, jumlah pengalihan, token bayar |
| `transactions`, `blocks` | buku besar simulasi Polygon Amoy |
| `reports` | laporan calo dari masyarakat |
| `stats` | penghitung penolakan (bot, NIK, mark-up, tiket palsu) |

### Endpoint
| Metode | Path | Fungsi |
|---|---|---|
| GET | `/api/state?wallet=` | semua data untuk UI (tiket, saldo, kuota, buku besar, statistik, laporan) |
| POST | `/api/rejections` | catat penolakan form dari frontend ke statistik (mark-up juga ke buku besar) |
| POST | `/api/orders` | simpan pesanan: bayar stablecoin + cetak tiket |
| GET | `/api/passes/:id/qr` | kode QR dinamis (HMAC, berganti tiap 15 dtk) |
| POST | `/api/passes/:id/transfer` | pengalihan nama resmi (≤ harga beli, maks. 1x) |
| POST | `/api/gate/scan` | pindai di gerbang: kode QR + NIK KTP |
| GET | `/api/verify/:code` | cek keaslian tiket (NIK disamarkan) |
| POST | `/api/reports` | kirim laporan calo |
| POST | `/api/wallets/:address/faucet` | saldo uji |
| POST | `/api/reset` | kembalikan data demo |

### Yang tetap dijaga server
- **Rate limit** per IP untuk `POST /api/orders` (maks. 10 per menit) → kelebihan = 429.
- **Harga dihitung server** dari data destinasi, bukan dari kiriman browser; saldo & kuota harus cukup.
- **QR dinamis = HMAC(secret, tokenId, jendela 15 dtk)**; screenshot lama otomatis tidak cocok.
- **NIK** disimpan bersama hash-nya; endpoint publik hanya menampilkan versi tersamar.

### Status backend
- [x] Database SQLite (`server/db.ts`) dengan data awal otomatis
- [x] API Express (`server/routes.ts`) + QR HMAC & rate limiter (`server/security.ts`)
- [x] Frontend memakai API (`src/api/client.ts`); data tetap ada setelah reload
- [x] Uji validasi form frontend: `npm run test:forms` (16 skenario, tanpa server)
- [x] Uji API penyimpanan & gerbang: `npm run test:api` (16 skenario; server harus menyala; data demo di-reset)

### Menjalankan backend
```bash
npm run dev        # Express + Vite di http://localhost:3000, API di /api
npm run test:forms # uji validasi form (frontend)
npm run test:api   # uji API penyimpanan & gerbang
```
Hapus folder `data/` untuk membuat ulang database dari awal. Variabel opsional: `QR_SECRET`, `NIK_SALT`, `TOURPASS_DB`.

### Catatan produksi
- NIK masih disimpan apa adanya untuk pemilik tiket; di produksi perlu dienkripsi.
- Rate limiter & secret QR tersimpan di memori; untuk banyak server perlu Redis dan secret tetap (`QR_SECRET`).
- Belum ada login: dompet demo dipakai sebagai identitas pengguna.

### Simulasi Anti-Calo (Panduan Demo)
Tombol **Simulasi Anti-Calo** di bar Panduan Demo membuka 11 skenario serangan. Skenario form diuji dengan fungsi validasi frontend yang sama dengan form asli; skenario gerbang dikirim ke server. Setiap penolakan dicatat ke statistik.

| Skenario | Diperiksa oleh | Hasil |
|---|---|---|
| NIK ganda dalam 1 pesanan | `validateCheckoutForm` | `INVALID_GUESTS` |
| NIK sudah punya tiket | `validateCheckoutForm` | `INVALID_GUESTS` |
| NIK palsu / asal ketik | `validateCheckoutForm` | `INVALID_GUESTS` |
| Borong 6 tiket | `validateCheckoutForm` | `TOO_MANY_TICKETS` |
| Lewati verifikasi manusia | `validateCheckoutForm` | `NOT_VERIFIED` |
| Bot isi form 0,3 dtk | `validateCheckoutForm` | `TOO_FAST` |
| Jual ulang 3x harga | `validateTransferForm` | `OVERPRICE` / `TRANSFER_LIMIT` |
| Screenshot QR | server `/api/gate/scan` | `stale` |
| KTP beda dengan tiket | server `/api/gate/scan` | `mismatch` |
| Tiket dipakai 2x | form + server | `valid` lalu `replay` |
| Bot isi form 500x | `runBotAttack` → `validateCheckoutForm` | 0 lolos |

"Tiket dipakai 2x" menyimpan 1 tiket uji Komodo (memotong saldo IDRX demo); pakai **Reset Data Demo** untuk mengembalikan.
