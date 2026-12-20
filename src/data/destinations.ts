export interface TimeSlot {
  time: string;
  left: number;
}

export interface RangerInfo {
  name: string;
  title: string;
  badgeNumber: string;
  avatar: string;
  responseTime: string;
  experience: string;
}

export interface Destination {
  id: string;
  name: string;
  shortName: string;
  location: string;
  province: string;
  island: 'Jawa' | 'Bali' | 'Nusa Tenggara' | 'Papua';
  timezone: string;
  parkAuthority: string;
  conservationFund: string;
  conservationFocus: string;
  basePrice: number;
  totalDailyQuota: number;
  remainingQuota: number;
  category: 'heritage' | 'volcano' | 'marine' | 'nature' | 'culture';
  duration: string;
  guidelines: string;
  categoryLabel: string;
  slots: TimeSlot[];
  coordinates: string;
  lat: number;
  lng: number;
  mapCoords: { x: number; y: number };
  weather: { temp: string; condition: string };
  elevation: string;
  imageUrl: string;
  gallery: string[];
  rating: number;
  reviewCount: number;
  ranger: RangerInfo;
  highlights: string[];
  description: string;
}

export const DESTINATIONS: Destination[] = [
  {
    id: 'borobudur',
    name: 'Candi Borobudur — Pendakian Struktur Sunrise',
    shortName: 'Candi Borobudur',
    location: 'Magelang, Jawa Tengah',
    province: 'Jawa Tengah',
    island: 'Jawa',
    timezone: 'WIB',
    parkAuthority: 'Balai Konservasi Borobudur',
    conservationFund: 'Dana Pemeliharaan Batu Andesit & Relief Cagar Budaya',
    conservationFocus: 'Konservasi batu andesit abad ke-8, restorasi drainase stupa & edukasi warisan dunia UNESCO.',
    basePrice: 455000,
    totalDailyQuota: 150,
    remainingQuota: 85,
    category: 'heritage',
    categoryLabel: 'Cagar Budaya UNESCO',
    duration: '2.5 Jam',
    guidelines: 'Wajib sandal Upanat & pemandu bersertifikasi BKB',
    coordinates: '7.6079° S, 110.2038° E',
    lat: -7.6079,
    lng: 110.2038,
    mapCoords: { x: 30.5, y: 73.5 },
    weather: { temp: '22°C', condition: 'Sejuk & Berkabut' },
    elevation: '265 mdpl',
    imageUrl: 'https://images.unsplash.com/photo-1596402184320-417e7178b2cd?auto=format&fit=crop&w=1200&q=80',
    gallery: [
      'https://images.unsplash.com/photo-1596402184320-417e7178b2cd?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1620549146396-9024d914cd99?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1735315853160-c167783cd957?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1588312578101-cacee14bb0ab?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1780771561705-8346a35d6c35?auto=format&fit=crop&w=800&q=80'
    ],
    rating: 4.9,
    reviewCount: 148,
    ranger: {
      name: 'Bambang Supriyanto',
      title: 'Pamong Budaya Ahli & Pemandu Senior',
      badgeNumber: 'BKB-PAMONG-042',
      avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=200&q=80',
      responseTime: 'Respon < 15 menit',
      experience: '14 tahun pengalaman konservasi cagar budaya'
    },
    highlights: [
      'SIMAKSI Resmi Balai Konservasi Termasuk',
      'Sandal Khusus Upanat Tersedia',
      'Pemandu Berlisensi BKB Resmi',
      'Asuransi PT Jasa Raharja Terjamin'
    ],
    description: 'Akses eksklusif menaiki monumen Buddha terbesar di dunia sebelum fajar dengan pembatasan ketat beban struktur batu kuno.',
    slots: [
      { time: '05:30', left: 14 },
      { time: '06:15', left: 31 },
      { time: '08:00', left: 40 },
      { time: '15:30', left: 0 }
    ]
  },
  {
    id: 'bromo',
    name: 'Gunung Bromo — Sunrise Penanjakan I & Kaldera Tengger',
    shortName: 'Bromo Penanjakan',
    location: 'Probolinggo, Jawa Timur',
    province: 'Jawa Timur',
    island: 'Jawa',
    timezone: 'WIB',
    parkAuthority: 'Balai Besar TN Bromo Tengger Semeru',
    conservationFund: 'Dana Konservasi Ekosistem Pasir Berbisik & Budaya Tengger',
    conservationFocus: 'Pelestarian flora edelweiss jawa, rehabilitasi sabana laut pasir, dan pemberdayaan masyarakat adat.',
    basePrice: 150000,
    totalDailyQuota: 220,
    remainingQuota: 96,
    category: 'volcano',
    categoryLabel: 'Taman Nasional',
    duration: '4.5 Jam',
    guidelines: 'Akses kendaraan khusus Jeep 4WD Paguyuban Tengger',
    coordinates: '7.9425° S, 112.9530° E',
    lat: -7.9425,
    lng: 112.9530,
    mapCoords: { x: 37.2, y: 76.5 },
    weather: { temp: '7°C', condition: 'Sangat Dingin' },
    elevation: '2.329 mdpl',
    imageUrl: 'https://images.unsplash.com/photo-1588668214407-6ea9a6d8c272?auto=format&fit=crop&w=1200&q=80',
    gallery: [
      'https://images.unsplash.com/photo-1588668214407-6ea9a6d8c272?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1602154663343-89fe0bf541ab?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1587651687979-77cf05d1b841?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1781813377841-a3a25348ed17?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1597553716923-45474a48fbe4?auto=format&fit=crop&w=800&q=80'
    ],
    rating: 4.9,
    reviewCount: 312,
    ranger: {
      name: 'Wayan Sutrisno',
      title: 'Kepala Resort Konservasi Tengger',
      badgeNumber: 'BBTNBTS-RS-108',
      avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=200&q=80',
      responseTime: 'Respon < 10 menit',
      experience: '12 tahun memimpin patroli kaldera Semeru & Bromo'
    },
    highlights: [
      'Izin Masuk Resmi Balai Besar TNBTS',
      'Akses Jalur Sunrise Penanjakan I',
      'Monitoring Cuaca Suhu Ekstrem Real-Time',
      'Asuransi PT Jasa Raharja Terjamin'
    ],
    description: 'Menyaksikan magisnya lautan kabut kaldera vulkanik Bromo dan Batok saat siluet matahari terbit menyinari cakrawala timur Jawa.',
    slots: [
      { time: '03:30', left: 52 },
      { time: '04:15', left: 44 },
      { time: '10:00', left: 0 }
    ]
  },
  {
    id: 'ijen',
    name: 'Kawah Ijen — Ekspedisi Blue Fire & Danau Asam Vulkanik',
    shortName: 'Kawah Ijen Blue Fire',
    location: 'Banyuwangi - Bondowoso, Jawa Timur',
    province: 'Jawa Timur',
    island: 'Jawa',
    timezone: 'WIB',
    parkAuthority: 'Balai Besar Konservasi Sumber Daya Alam (BBKSDA)',
    conservationFund: 'Dana Keselamatan Penambang Tradisional & Konservasi Kaldera',
    conservationFocus: 'Edukasi jalur pendakian aman, pembagian masker gas dan perlindungan area kawah belerang alami.',
    basePrice: 100000,
    totalDailyQuota: 180,
    remainingQuota: 63,
    category: 'volcano',
    categoryLabel: 'Cagar Alam & Geopark',
    duration: '6 Jam',
    guidelines: 'Masker respirator gas khusus dan senter kepala wajib',
    coordinates: '8.0583° S, 114.2422° E',
    lat: -8.0583,
    lng: 114.2422,
    mapCoords: { x: 41.5, y: 78.5 },
    weather: { temp: '11°C', condition: 'Dingin & Berangin' },
    elevation: '2.799 mdpl',
    imageUrl: 'https://images.unsplash.com/photo-1629735990937-8c24ffd1a413?auto=format&fit=crop&w=1200&q=80',
    gallery: [
      'https://images.unsplash.com/photo-1629735990937-8c24ffd1a413?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1603725616907-82eb483d7dea?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1603718989452-e832af5e2b1e?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1536146094120-8d7fcbc4c45b?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1678774267521-af5ea575d910?auto=format&fit=crop&w=800&q=80'
    ],
    rating: 4.8,
    reviewCount: 226,
    ranger: {
      name: 'Rahmat Hidayat',
      title: 'Pemandu Jalur Geologi Kawah',
      badgeNumber: 'BBKSDA-IJN-073',
      avatar: 'https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?auto=format&fit=crop&w=200&q=80',
      responseTime: 'Respon < 15 menit',
      experience: '9 tahun pendampingan jalur kawah api biru'
    },
    highlights: [
      'Tiket SIMAKSI Resmi BBKSDA Jatim',
      'Inspeksi Keselamatan Gas Belerang',
      'Pemandu Lokal Paguyuban Penambang',
      'Asuransi PT Jasa Raharja Terjamin'
    ],
    description: 'Fenomena langka kobaran api biru belerang di dasar kawah terasam di dunia yang hanya terlihat saat pekatnya malam sebelum fajar.',
    slots: [
      { time: '01:00', left: 28 },
      { time: '02:00', left: 35 },
      { time: '12:00', left: 0 }
    ]
  },
  {
    id: 'uluwatu',
    name: 'Pura Luhur Uluwatu — Tebing Samudra & Pertunjukan Tari Kecak',
    shortName: 'Pura Uluwatu & Kecak',
    location: 'Pecatu, Badung, Bali',
    province: 'Bali',
    island: 'Bali',
    timezone: 'WITA',
    parkAuthority: 'Desa Adat Pecatu & Dinas Kebudayaan Badung',
    conservationFund: 'Dana Pelestarian Adat, Tari Sakral & Tebing Karang',
    conservationFocus: 'Pemeliharaan tebing curam 70 meter dari abrasi gelombang samudra dan pelestarian komunitas penari lokal.',
    basePrice: 150000,
    totalDailyQuota: 400,
    remainingQuota: 118,
    category: 'culture',
    categoryLabel: 'Warisan Spiritual',
    duration: '90 Menit',
    guidelines: 'Kain sarung dan selendang kuning wajib dikenakan',
    coordinates: '8.8290° S, 115.0849° E',
    lat: -8.8290,
    lng: 115.0849,
    mapCoords: { x: 44.8, y: 81.2 },
    weather: { temp: '28°C', condition: 'Cerah Berangin' },
    elevation: '70 m tebing laut',
    imageUrl: 'https://images.unsplash.com/photo-1604842937136-1648761a6256?auto=format&fit=crop&w=1200&q=80',
    gallery: [
      'https://images.unsplash.com/photo-1604842937136-1648761a6256?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1601468846763-3d29335ccaa5?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1702318192103-30ce1a291c53?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1746932715477-85232fcfedf8?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1664918706173-6349ca225dd0?auto=format&fit=crop&w=800&q=80'
    ],
    rating: 4.9,
    reviewCount: 420,
    ranger: {
      name: 'I Gusti Ngurah Oka',
      title: 'Kelian Adat Pecatu & Koordinator Tari',
      badgeNumber: 'ADAT-PCT-019',
      avatar: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=200&q=80',
      responseTime: 'Respon < 5 menit',
      experience: '18 tahun menjaga kelestarian pura dan seni tari Kecak'
    },
    highlights: [
      'Akses Masuk Kawasan Suci Pura Luhur',
      'Termasuk Tiket Pagelaran Tari Kecak Sunset',
      'Kain Sarung & Selendang Tradisional Disediakan',
      'Jaminan Tempat Duduk Tribun Samudra'
    ],
    description: 'Harmoni paduan suara ritmis 50 penari Kecak di panggung tebing samudra terbuka dengan latar belakang matahari terbenam spektakuler.',
    slots: [
      { time: '17:00', left: 64 },
      { time: '18:00', left: 54 },
      { time: '19:00', left: 0 }
    ]
  },
  {
    id: 'komodo',
    name: 'Taman Nasional Komodo — Trekking Pulau Padar & Loh Liang',
    shortName: 'TN Komodo & Padar',
    location: 'Labuan Bajo, Nusa Tenggara Timur',
    province: 'Nusa Tenggara Timur',
    island: 'Nusa Tenggara',
    timezone: 'WITA',
    parkAuthority: 'Balai Taman Nasional Komodo (BTNK)',
    conservationFund: 'Dana Perlindungan Habitat Varanus Komodoensis',
    conservationFocus: 'Patroli anti-perburuan liar rusa & monitoring satwa purba komodo di pulau terluar.',
    basePrice: 250000,
    totalDailyQuota: 60,
    remainingQuota: 42,
    category: 'nature',
    categoryLabel: 'Biosphere Reserve',
    duration: 'Sehari Penuh',
    guidelines: 'Wajib didampingi Ranger resmi berlisensi BTNK',
    coordinates: '8.5364° S, 119.4917° E',
    lat: -8.5364,
    lng: 119.4917,
    mapCoords: { x: 55.8, y: 79.5 },
    weather: { temp: '31°C', condition: 'Tropis Cerah' },
    elevation: 'Pantai & Bukit Padar',
    imageUrl: 'https://images.unsplash.com/photo-1604560929658-bbc3c2ba6a36?auto=format&fit=crop&w=1200&q=80',
    gallery: [
      'https://images.unsplash.com/photo-1604560929658-bbc3c2ba6a36?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1571366343168-631c5bcca7a4?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1767986857017-0b1f95af57b1?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1660280274563-767dd6b56374?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1571880826835-7ab2b833ad07?auto=format&fit=crop&w=800&q=80'
    ],
    rating: 5.0,
    reviewCount: 189,
    ranger: {
      name: 'Yulius Dima',
      title: 'Senior Forest Ranger BTNK',
      badgeNumber: 'BTNK-RNGR-005',
      avatar: 'https://images.unsplash.com/photo-1492562080023-ab3db95bfbce?auto=format&fit=crop&w=200&q=80',
      responseTime: 'Respon < 20 menit',
      experience: '16 tahun pengawas habitat satwa purba Komodo'
    },
    highlights: [
      'SIMAKSI Resmi Balai TN Komodo',
      'Pendampingan Ranger Bersenjata Tongkat Khusus',
      'Akses Puncak Teluk Tiga Warna Padar',
      'Asuransi PT Jasa Raharja Terjamin'
    ],
    description: 'Penjelajahan formasi tiga teluk berpasir kontras di Pulau Padar dan pengamatan langsung satwa purba Komodo di alam bebas.',
    slots: [
      { time: '06:00', left: 18 },
      { time: '07:30', left: 24 },
      { time: '09:00', left: 0 }
    ]
  },
  {
    id: 'rajaampat',
    name: 'Raja Ampat — Gugusan Karst Piaynemo & Labirin Karang Bahari',
    shortName: 'Piaynemo Raja Ampat',
    location: 'Waigeo Selatan, Papua Barat Daya',
    province: 'Papua Barat Daya',
    island: 'Papua',
    timezone: 'WIT',
    parkAuthority: 'BLUD UPTD Pengelolaan KKP Kepulauan Raja Ampat',
    conservationFund: 'Dana Pemeliharaan Terumbu Karang Segitiga Karang Dunia',
    conservationFocus: 'Perlindungan 75% spesies karang dunia, patroli biota laut manta ray & terumbu karang virgin.',
    basePrice: 500000,
    totalDailyQuota: 40,
    remainingQuota: 9,
    category: 'marine',
    categoryLabel: 'Marine Protected Area',
    duration: 'Sehari Penuh',
    guidelines: 'Wajib membawa Pin Tarif Jasa Lingkungan (TLBL) resmi',
    coordinates: '0.5606° S, 130.2709° E',
    lat: -0.5606,
    lng: 130.2709,
    mapCoords: { x: 80.5, y: 39.0 },
    weather: { temp: '29°C', condition: 'Laut Tenang & Tropis' },
    elevation: 'Karst 120 mdpl',
    imageUrl: 'https://images.unsplash.com/photo-1516690561799-46d8f74f9abf?auto=format&fit=crop&w=1200&q=80',
    gallery: [
      'https://images.unsplash.com/photo-1516690561799-46d8f74f9abf?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1570789210967-2cac24afeb00?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1745917784557-a93bf209232c?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1715940094024-b704b7493be4?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1675377668920-86545643d25c?auto=format&fit=crop&w=800&q=80'
    ],
    rating: 5.0,
    reviewCount: 97,
    ranger: {
      name: 'Frederik Mandosir',
      title: 'Pengawas Kawasan Konservasi Perairan',
      badgeNumber: 'BLUD-R4-KKP-012',
      avatar: 'https://images.unsplash.com/photo-1501196354995-cbb51c65aaea?auto=format&fit=crop&w=200&q=80',
      responseTime: 'Respon < 30 menit',
      experience: '15 tahun penjaga segitiga terumbu karang Raja Ampat'
    },
    highlights: [
      'Pin Jasa Pemeliharaan Lingkungan Resmi (TLBL)',
      'Akses Dermaga & Tangga Kayu Panorama Piaynemo',
      'Patroli Biota Terumbu Karang Berkelanjutan',
      'Asuransi PT Jasa Raharja Terjamin'
    ],
    description: 'Pemandangan spektakuler gugusan pulau karang karst zamrud di atas air laut kristal toska paling kaya biodiversitas di planet bumi.',
    slots: [
      { time: '07:00', left: 5 },
      { time: '11:00', left: 4 },
      { time: '14:00', left: 0 }
    ]
  }
];

export interface SmartPass {
  tokenId: number;
  destId: string;
  visitDate: string;
  slotTime: string;
  slotNumber: string;
  pricePaid: number;
  status: 'active' | 'redeemed' | 'listed';
  mintedAt: string;
  redeemedAt: string | null;
  txHash: string;
  blockNumber: number;
  contractAddress: string;
  tokenStandard: string;
  network: string;
  ownerWallet: string;
  ipfsMetadataUri: string;
  listPrice: number | null;
  securityHash: string;
  holderName: string;
  holderNik: string;
  refreshedAt: number;
  transferCount?: number; // Berapa kali tiket sudah dialihkan nama (maks. ANTI_CALO_RULES.maxTransfersPerTicket)
  isOnChain?: boolean; // true hanya jika benar-benar dicetak ke jaringan blockchain publik
  chainTokenId?: number | null; // Token ID di kontrak TourPassNFTV2 (mode on-chain)
  listPriceOnchain?: string | null; // Harga jual-ulang resmi on-chain, mis. "9,24 mUSDC"
  listPriceUnits?: string | null; // Harga jual-ulang dalam satuan terkecil mUSDC (hanya di daftar bursa)
}
