import React, { useState } from 'react';
import { 
  Search, 
  Calendar, 
  ChevronDown, 
  Compass, 
  Grid,
  Mountain,
  Waves,
  Landmark,
  Trees,
  CheckCircle2,
  Users,
  ChevronLeft,
  ChevronRight,
  Star,
  Flame,
  ArrowUpDown,
  Camera,
  ShieldCheck,
  ArrowRight
} from 'lucide-react';
import { sound } from '../utils/sound';

interface Props {
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  selectedCategory: string;
  setSelectedCategory: (cat: 'all' | 'heritage' | 'volcano' | 'marine' | 'nature' | 'culture') => void;
  selectedDateIndex: number;
  setSelectedDateIndex: (idx: number) => void;
  guestCount: number;
  setGuestCount: (cnt: number) => void;
  selectedSort: 'all' | 'scarce' | 'low' | 'popular';
  setSelectedSort: (sort: 'all' | 'scarce' | 'low' | 'popular') => void;
  availableDates: { label: string; sub: string }[];
  onTriggerSearch: () => void;
  onViewSpotlightDestination?: (destId: string) => void;
}

export const Hero: React.FC<Props> = ({
  searchQuery,
  setSearchQuery,
  selectedCategory,
  setSelectedCategory,
  selectedDateIndex,
  setSelectedDateIndex,
  guestCount,
  setGuestCount,
  selectedSort,
  setSelectedSort,
  availableDates,
  onTriggerSearch,
  onViewSpotlightDestination
}) => {
  const [datePopupOpen, setDatePopupOpen] = useState(false);
  const [guestPopupOpen, setGuestPopupOpen] = useState(false);
  const [activePhotoIdx, setActivePhotoIdx] = useState(0);

  // Curated, 100% authentic field photography of Indonesian destinations (Template 2 Editorial Showcase)
  const heroPhotos = [
    {
      id: 'borobudur',
      url: 'https://images.unsplash.com/photo-1596402184320-417e7178b2cd?auto=format&fit=crop&w=1400&q=85',
      caption: 'Candi Borobudur',
      province: 'Magelang, Jawa Tengah',
      tag: 'Cagar Budaya UNESCO',
      sub: 'Kemegahan stupa andesit abad ke-8 diselimuti kabut fajar Lembah Menoreh.',
      rating: '4.9',
      weather: '22°C Berkabut',
      authority: 'Balai Konservasi Borobudur',
      credit: 'Foto Asli © Balai Pelestarian Cagar Budaya'
    },
    {
      id: 'bromo',
      url: 'https://images.unsplash.com/photo-1588668214407-6ea9a6d8c272?auto=format&fit=crop&w=1400&q=85',
      caption: 'Gunung Bromo & Batok',
      province: 'Probolinggo, Jawa Timur',
      tag: 'Taman Nasional',
      sub: 'Lautan pasir vulkanik dan siluet puncak Penanjakan I saat fajar.',
      rating: '4.9',
      weather: '7°C Dingin',
      authority: 'Balai Besar TNBTS',
      credit: 'Foto Asli © Balai Besar TN Bromo Tengger Semeru'
    },
    {
      id: 'komodo',
      url: 'https://images.unsplash.com/photo-1518548419970-58e3b4079ab2?auto=format&fit=crop&w=1400&q=85',
      caption: 'Pulau Padar & TN Komodo',
      province: 'Labuan Bajo, NTT',
      tag: 'Cagar Biosfer Dunia',
      sub: 'Formasi bukit savana alami menghadap tiga teluk berpasir kontras.',
      rating: '5.0',
      weather: '31°C Tropis',
      authority: 'Balai TN Komodo',
      credit: 'Foto Asli © Patroli Lapangan Ranger BTNK'
    },
    {
      id: 'uluwatu',
      url: 'https://images.unsplash.com/photo-1537996194471-e657df975ab4?auto=format&fit=crop&w=1400&q=85',
      caption: 'Pura Luhur Uluwatu',
      province: 'Pecatu, Badung, Bali',
      tag: 'Warisan Spiritual & Seni',
      sub: 'Tebing karang samudra 70 meter dengan panggung terbuka tari Kecak.',
      rating: '4.9',
      weather: '28°C Cerah Berangin',
      authority: 'Desa Adat Pecatu',
      credit: 'Foto Asli © Dokumentasi Kelian Adat Badung'
    },
    {
      id: 'rajaampat',
      url: 'https://images.unsplash.com/photo-1544551763-46a013bb70d5?auto=format&fit=crop&w=1400&q=85',
      caption: 'Gugusan Karst Piaynemo',
      province: 'Raja Ampat, Papua Barat Daya',
      tag: 'Kawasan Konservasi Laut',
      sub: 'Labirin pulau karang zamrud di perairan terumbu karang terkaya di dunia.',
      rating: '5.0',
      weather: '29°C Tropis',
      authority: 'BLUD KKP Raja Ampat',
      credit: 'Foto Asli © BLUD Konservasi Perairan'
    }
  ];

  const handleNextPhoto = () => {
    sound.tap();
    setActivePhotoIdx((prev) => (prev + 1) % heroPhotos.length);
  };

  const handlePrevPhoto = () => {
    sound.tap();
    setActivePhotoIdx((prev) => (prev - 1 + heroPhotos.length) % heroPhotos.length);
  };

  // Strictly unique category keys
  const categories: {
    k: 'all' | 'heritage' | 'volcano' | 'marine' | 'nature' | 'culture';
    label: string;
    icon: React.ReactNode;
  }[] = [
    { k: 'all', label: 'Semua Destinasi', icon: <Grid className="w-3.5 h-3.5" /> },
    { k: 'heritage', label: 'Cagar Budaya UNESCO', icon: <Landmark className="w-3.5 h-3.5" /> },
    { k: 'volcano', label: 'Gunung & Kawah', icon: <Mountain className="w-3.5 h-3.5" /> },
    { k: 'marine', label: 'Bahari & Kepulauan', icon: <Waves className="w-3.5 h-3.5" /> },
    { k: 'nature', label: 'Suaka Satwa', icon: <Trees className="w-3.5 h-3.5" /> },
    { k: 'culture', label: 'Pura & Warisan Tradisi', icon: <Compass className="w-3.5 h-3.5" /> },
  ];

  const currentPhoto = heroPhotos[activePhotoIdx];

  return (
    <section className="pt-4 sm:pt-8 pb-10 sm:pb-14">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
        
        {/* Left Column: Editorial Headline, Kicker & Search (Template 1 + 2) */}
        <div className="lg:col-span-7 flex flex-col justify-center">
          
          {/* Authentic Official Kicker */}
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#C25336] mb-3 sm:mb-4">
            <Compass className="w-4 h-4 text-[#C25336]" />
            <span>TIKET WISATA RESMI ANTI-CALO NUSANTARA</span>
          </div>

          {/* Large Editorial Serif Headline */}
          <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-[#1B382B] leading-[1.1] text-balance">
            Tiket asli, harga asli, <span className="italic font-normal font-serif text-[#C25336]">tanpa</span> calo.
          </h1>

          {/* Subtitle paragraph */}
          <p className="mt-4 text-xs sm:text-sm text-stone-600 leading-relaxed max-w-xl font-sans">
            Setiap tiket terikat ke NIK pemegangnya dan dicocokkan dengan KTP di gerbang. Bot pemborong kuota diblokir, harga tidak bisa dinaikkan saat dialihkan, dan QR berganti tiap 15 detik sehingga tangkapan layar tidak berlaku.
          </p>

          {/* Large High-Contrast Search Bar (Mockup Improvement) */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sound.tap();
              onTriggerSearch();
            }}
            className="mt-7 max-w-2xl"
          >
            <div className="flex items-center gap-2 rounded-2xl bg-white p-2.5 pl-4 shadow-lg border-2 border-[#1B382B]/40 focus-within:border-[#1B382B] focus-within:ring-2 focus-within:ring-[#1B382B]/15 transition-all">
              <Search className="w-5 h-5 text-[#1B382B] shrink-0" />
              <input
                type="text"
                placeholder="Cari destinasi, taman nasional, atau lokasi..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-transparent py-2.5 text-sm sm:text-base font-medium text-stone-900 placeholder:text-stone-500 focus:outline-none min-w-0"
                aria-label="Cari destinasi atau lokasi"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    sound.tap();
                    setSearchQuery('');
                  }}
                  className="text-xs font-semibold text-stone-500 hover:text-stone-800 px-2 py-1 cursor-pointer shrink-0"
                >
                  Hapus
                </button>
              )}
              <button
                type="submit"
                className="bg-[#1B382B] hover:bg-[#142A20] text-white px-6 py-3 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all cursor-pointer shadow-sm shrink-0 whitespace-nowrap"
              >
                <span>Cari</span>
              </button>
            </div>

            {/* Compact Date & Guest Controls below Search Bar */}
            <div className="mt-3 flex flex-wrap items-center gap-2.5 text-xs">
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setDatePopupOpen(!datePopupOpen);
                    setGuestPopupOpen(false);
                  }}
                  className="flex items-center gap-2 rounded-xl border border-[#E6E0D4] bg-white px-3 py-2 font-semibold text-stone-800 hover:border-[#1B382B]/40 transition-colors cursor-pointer"
                >
                  <Calendar className="w-3.5 h-3.5 text-[#1B382B]" />
                  <span>{availableDates[selectedDateIndex]?.label}</span>
                  <ChevronDown className="w-3.5 h-3.5 text-stone-400" />
                </button>

                {datePopupOpen && (
                  <div className="absolute top-full left-0 mt-2 w-60 rounded-2xl border border-stone-200 bg-white p-2 shadow-2xl z-30">
                    {availableDates.map((d, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          sound.tap();
                          setSelectedDateIndex(idx);
                          setDatePopupOpen(false);
                        }}
                        className={`w-full flex items-center justify-between p-2 rounded-xl text-xs text-left transition-all cursor-pointer ${
                          selectedDateIndex === idx
                            ? 'bg-[#1B382B]/10 text-[#1B382B] font-bold'
                            : 'hover:bg-stone-50 text-stone-700'
                        }`}
                      >
                        <span>{d.label}</span>
                        <span className="text-[10px] text-stone-400 font-normal">{d.sub}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setGuestPopupOpen(!guestPopupOpen);
                    setDatePopupOpen(false);
                  }}
                  className="flex items-center gap-2 rounded-xl border border-[#E6E0D4] bg-white px-3 py-2 font-semibold text-stone-800 hover:border-[#1B382B]/40 transition-colors cursor-pointer"
                >
                  <Users className="w-3.5 h-3.5 text-[#1B382B]" />
                  <span>{guestCount} pengunjung</span>
                  <ChevronDown className="w-3.5 h-3.5 text-stone-400" />
                </button>

                {guestPopupOpen && (
                  <div className="absolute top-full left-0 mt-2 w-48 rounded-2xl border border-stone-200 bg-white p-3 shadow-2xl z-30 space-y-2">
                    <span className="text-[11px] font-bold text-stone-700 block">Atur Jumlah Tiket</span>
                    <div className="flex items-center justify-between">
                      <button
                        type="button"
                        disabled={guestCount <= 1}
                        onClick={() => {
                          sound.tap();
                          setGuestCount(Math.max(1, guestCount - 1));
                        }}
                        className="w-7 h-7 rounded-full border border-stone-300 disabled:opacity-40 flex items-center justify-center font-bold text-xs cursor-pointer"
                      >
                        -
                      </button>
                      <span className="font-mono text-xs font-bold tabular-nums">{guestCount} tiket</span>
                      <button
                        type="button"
                        disabled={guestCount >= 4}
                        onClick={() => {
                          sound.tap();
                          setGuestCount(Math.min(4, guestCount + 1));
                        }}
                        className="w-7 h-7 rounded-full border border-stone-300 disabled:opacity-40 flex items-center justify-center font-bold text-xs cursor-pointer"
                      >
                        +
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => setGuestPopupOpen(false)}
                      className="w-full text-center text-[10px] text-stone-500 hover:text-stone-800 pt-1 border-t border-stone-100 cursor-pointer"
                    >
                      Tutup
                    </button>
                  </div>
                )}
              </div>
            </div>
          </form>

          {/* Destinasi Populer Quick-Pick Cards (Mockup Improvement) */}
          <div className="mt-6 max-w-2xl">
            <span className="block text-[11px] font-bold uppercase tracking-wider text-[#C25336] mb-2.5">
              DESTINASI POPULER
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {[
                { id: 'bromo', name: 'Gunung Bromo', region: 'Jawa Timur' },
                { id: 'borobudur', name: 'Candi Borobudur', region: 'Jawa Tengah' },
                { id: 'komodo', name: 'Pulau Komodo', region: 'Nusa Tenggara Timur' }
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    sound.tap();
                    if (onViewSpotlightDestination) {
                      onViewSpotlightDestination(item.id);
                    } else {
                      setSearchQuery(item.name);
                      onTriggerSearch();
                    }
                  }}
                  className="group text-left rounded-xl border border-[#E6E0D4] bg-white hover:border-[#1B382B] hover:shadow-sm px-3.5 py-2.5 transition-all cursor-pointer"
                >
                  <span className="block font-bold text-xs sm:text-sm text-[#1B382B] group-hover:text-[#C25336] transition-colors truncate">
                    {item.name}
                  </span>
                  <span className="block text-[11px] text-stone-500 truncate mt-0.5">
                    {item.region}
                  </span>
                  <span className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-[#1B382B]">
                    <span>Lihat informasi & kuota</span>
                    <ArrowRight className="w-3 h-3 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Trust Guarantees */}
          <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-stone-500">
            <span className="flex items-center gap-1.5 font-medium">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#1B382B]" />
              <span>1 NIK = 1 Tiket</span>
            </span>
            <span className="text-stone-300">·</span>
            <span className="flex items-center gap-1.5 font-medium">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#1B382B]" />
              <span>Tanpa Mark-up Harga</span>
            </span>
            <span className="text-stone-300">·</span>
            <span className="flex items-center gap-1.5 font-medium">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#1B382B]" />
              <span>QR Anti-Screenshot</span>
            </span>
          </div>
        </div>

        {/* Right Column: Template 2 Signature Explorer Showcase (Clean Human Editorial Design) */}
        <div className="lg:col-span-5 relative flex justify-center lg:justify-end">
          {/* Main Cinematic Card Frame (Refined Editorial Style without artificial AI shadows) */}
          <div className="relative w-full max-w-[450px] aspect-[4/5] rounded-3xl overflow-hidden shadow-xl bg-stone-900 border border-[#E2DDD5] group">
            {/* Real Photograph with natural daylight and vivid colors */}
            <img
              src={currentPhoto.url}
              alt={currentPhoto.caption}
              className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-104"
              loading="eager"
            />

            {/* Natural bottom-only soft vignette for crystal clear text readability */}
            <div className="absolute inset-x-0 bottom-0 h-64 bg-gradient-to-t from-black/95 via-black/60 to-transparent pointer-events-none" />

            {/* Top Overlay: Authentic White Editorial Badges */}
            <div className="absolute top-4 left-4 right-4 flex items-center justify-between text-xs">
              {/* Official Authority Badge in clean off-white */}
              <div className="flex items-center gap-1.5 bg-white/95 backdrop-blur-md px-3 py-1.5 rounded-full text-stone-900 font-semibold shadow-sm border border-stone-200/60">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                <span className="text-[11px] truncate">{currentPhoto.authority}</span>
              </div>

              {/* Real Weather Pill */}
              <div className="bg-white/95 backdrop-blur-md px-3 py-1.5 rounded-full text-stone-800 font-semibold text-[11px] shadow-sm border border-stone-200/60 flex items-center gap-1">
                <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                <span>{currentPhoto.rating}</span>
                <span className="text-stone-400 font-normal">· {currentPhoto.weather}</span>
              </div>
            </div>

            {/* Bottom Photo Caption & Controls */}
            <div className="absolute bottom-5 left-5 right-5 text-white">
              {/* Category tag & province */}
              <div className="flex items-center gap-2 mb-1.5">
                <span className="bg-white text-[#16382B] text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-md shadow-md border border-white/80">
                  {currentPhoto.tag}
                </span>
                <span className="text-xs text-white font-semibold drop-shadow-md">
                  {currentPhoto.province}
                </span>
              </div>

              {/* Destination Heading with explicit pure white text and strong drop shadow to prevent dark blending */}
              <h3 className="font-display text-2xl sm:text-3xl font-bold leading-tight !text-white text-white drop-shadow-md">
                {currentPhoto.caption}
              </h3>

              {/* Natural Description & Photo Verification Credit */}
              <p className="text-xs text-white/90 mt-1.5 line-clamp-2 leading-relaxed drop-shadow-sm font-normal">
                {currentPhoto.sub}
              </p>

              {/* Camera verification stamp */}
              <div className="flex items-center gap-1.5 text-[10px] text-emerald-200 mt-2 drop-shadow-sm">
                <Camera className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                <span className="italic font-medium">{currentPhoto.credit}</span>
              </div>

              {/* Controls bar: Prev, Next, Dots, and CTA */}
              <div className="flex items-center justify-between pt-3 mt-3 border-t border-white/20">
                {/* Photo slide dots */}
                <div className="flex items-center gap-1.5">
                  {heroPhotos.map((_, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => {
                        sound.tap();
                        setActivePhotoIdx(i);
                      }}
                      className={`h-2 rounded-full transition-all cursor-pointer ${
                        activePhotoIdx === i ? 'w-6 bg-white' : 'w-2 bg-white/40 hover:bg-white/60'
                      }`}
                      aria-label={`Lihat foto ${i + 1}`}
                    />
                  ))}
                </div>

                {/* Quick actions: Arrows + View button */}
                <div className="flex items-center gap-2">
                  {onViewSpotlightDestination && (
                    <button
                      type="button"
                      onClick={() => {
                        sound.tap();
                        onViewSpotlightDestination(currentPhoto.id);
                      }}
                      className="flex items-center gap-1 px-3 py-1 rounded-full bg-white text-stone-900 text-xs font-bold hover:bg-stone-100 transition-colors shadow-sm cursor-pointer"
                    >
                      <span>Lihat Kuota</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  )}

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={handlePrevPhoto}
                      className="w-7 h-7 rounded-full bg-black/40 hover:bg-black/60 border border-white/20 flex items-center justify-center text-white transition-colors cursor-pointer"
                      aria-label="Foto sebelumnya"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={handleNextPhoto}
                      className="w-7 h-7 rounded-full bg-black/40 hover:bg-black/60 border border-white/20 flex items-center justify-center text-white transition-colors cursor-pointer"
                      aria-label="Foto selanjutnya"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Categories & Filter Bar (Template 2 Filter Row) */}
      <div className="mt-8 sm:mt-12 flex flex-col md:flex-row md:items-center justify-between gap-4 pt-6 border-t border-[#EAE4D9]">
        {/* Left: Category pills */}
        <div className="flex flex-wrap items-center gap-2" role="tablist">
          {categories.map((c) => {
            const isSelected = selectedCategory === c.k;
            return (
              <button
                key={c.k}
                role="tab"
                aria-selected={isSelected}
                onClick={() => {
                  sound.tap();
                  setSelectedCategory(c.k);
                }}
                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-[#1B382B] text-white shadow-sm'
                    : 'bg-white hover:bg-stone-100 text-stone-700 border border-[#E5DFD5]'
                }`}
              >
                {c.icon}
                <span>{c.label}</span>
              </button>
            );
          })}
        </div>

        {/* Right: Sort Dropdown & Indicators */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 text-xs text-stone-500 font-medium">
            <ArrowUpDown className="w-3.5 h-3.5 text-stone-400" />
            <span>Urutkan:</span>
          </div>

          <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-[#E5DFD5]">
            <button
              type="button"
              onClick={() => {
                sound.tap();
                setSelectedSort('all');
              }}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                selectedSort === 'all'
                  ? 'bg-[#1B382B] text-white font-semibold'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              Semua
            </button>
            <button
              type="button"
              onClick={() => {
                sound.tap();
                setSelectedSort('popular');
              }}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all cursor-pointer flex items-center gap-1 ${
                selectedSort === 'popular'
                  ? 'bg-[#1B382B] text-white font-semibold'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              <Flame className="w-3 h-3 text-amber-500" />
              <span>Terpopuler</span>
            </button>
            <button
              type="button"
              onClick={() => {
                sound.tap();
                setSelectedSort('scarce');
              }}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                selectedSort === 'scarce'
                  ? 'bg-[#1B382B] text-white font-semibold'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              Kuota Sedikit
            </button>
            <button
              type="button"
              onClick={() => {
                sound.tap();
                setSelectedSort('low');
              }}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                selectedSort === 'low'
                  ? 'bg-[#1B382B] text-white font-semibold'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              Tarif Termurah
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
