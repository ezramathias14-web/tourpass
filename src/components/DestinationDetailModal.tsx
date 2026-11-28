import React, { useState } from 'react';
import { Destination } from '../data/destinations';
import { DestinationArt } from './DestinationArt';
import { WeatherWidget } from './WeatherWidget';
import { 
  X, 
  Clock, 
  MapPin, 
  ShieldCheck, 
  Ticket, 
  AlertCircle, 
  Star, 
  Share2, 
  Heart, 
  CheckCircle2, 
  Users, 
  Calendar,
  Compass,
  FileText,
  BadgeCheck,
  ChevronRight,
  Shield,
  Layers,
  Sparkles,
  Camera
} from 'lucide-react';
import { sound } from '../utils/sound';

interface Props {
  destination: Destination | null;
  availableDates?: { label: string; sub: string }[];
  onClose: () => void;
  onBook: (dest: Destination, slotTime?: string, visitDate?: string, guestCount?: number) => void;
}

export const DestinationDetailModal: React.FC<Props> = ({ 
  destination, 
  availableDates = [
    { label: 'Hari Ini, 7 Okt', sub: 'Sisa Kuota Terbuka' },
    { label: 'Besok, 8 Okt', sub: 'Tersedia' },
    { label: 'Lusa, 9 Okt', sub: 'Tersedia' },
    { label: 'Sabtu, 10 Okt', sub: 'Akhir Pekan' }
  ],
  onClose, 
  onBook 
}) => {
  const [activePhotoIdx, setActivePhotoIdx] = useState(0);
  const [imageError, setImageError] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  
  // Booking parameters inside modal (Template 1 style)
  const [selectedSlotIndex, setSelectedSlotIndex] = useState(0);
  const [selectedDateIdx, setSelectedDateIdx] = useState(0);
  const [guests, setGuests] = useState(1);

  if (!destination) return null;

  const gallery = destination.gallery && destination.gallery.length > 0 
    ? destination.gallery 
    : [destination.imageUrl];

  const currentSlot = destination.slots[selectedSlotIndex] || destination.slots[0];
  const currentDate = availableDates[selectedDateIdx] || availableDates[0];

  const baseTotal = destination.basePrice * guests;
  const conservationFee = 10000 * guests;
  const insuranceFee = 5000 * guests;
  const serviceFee = 5000;
  const grandTotal = baseTotal + conservationFee + insuranceFee + serviceFee;

  const handleShare = () => {
    sound.tap();
    navigator.clipboard.writeText(window.location.href);
    setCopiedShare(true);
    setTimeout(() => setCopiedShare(false), 2000);
  };

  const handleSaveToggle = () => {
    sound.tap();
    setIsSaved(!isSaved);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 md:p-6 overflow-y-auto">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm transition-opacity"
        onClick={() => {
          sound.tap();
          onClose();
        }}
      />

      {/* Modal Dialog (Template 1 Luxury Travel Detail Layout) */}
      <div className="relative z-10 w-full max-w-5xl max-h-[92vh] overflow-y-auto rounded-3xl border border-[#E5DFD5] bg-[#FAF8F5] text-slate-800 shadow-2xl my-auto">
        
        {/* Sticky Header Bar */}
        <div className="sticky top-0 z-20 flex items-center justify-between border-b border-[#E6E0D4] bg-[#FAF8F5]/95 backdrop-blur-md px-4 sm:px-8 py-3.5">
          <div className="flex items-center gap-2 text-xs font-medium text-stone-500 truncate">
            <span className="text-[#1B382B] font-semibold">{destination.island}</span>
            <span>/</span>
            <span className="truncate">{destination.province}</span>
            <span>/</span>
            <span className="text-stone-800 font-bold truncate">{destination.shortName}</span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleShare}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border border-stone-300 hover:bg-stone-100 text-stone-700 transition-colors cursor-pointer"
              title="Salin tautan destinasi"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{copiedShare ? 'Tersalin!' : 'Bagikan'}</span>
            </button>

            <button
              type="button"
              onClick={handleSaveToggle}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                isSaved 
                  ? 'border-rose-300 bg-rose-50 text-rose-600 font-bold' 
                  : 'border-stone-300 hover:bg-stone-100 text-stone-700'
              }`}
              title="Simpan ke favorit"
            >
              <Heart className={`w-3.5 h-3.5 ${isSaved ? 'fill-rose-500 text-rose-500' : ''}`} />
              <span className="hidden sm:inline">{isSaved ? 'Tersimpan' : 'Simpan'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                sound.tap();
                onClose();
              }}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-stone-200 hover:bg-stone-300 text-stone-800 transition-colors cursor-pointer ml-1"
              aria-label="Tutup detail"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-8 space-y-6">
          {/* Destination Title & Meta Info */}
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-900 bg-emerald-100 border border-emerald-200/90 px-3 py-1 rounded-md shadow-xs">
                {destination.categoryLabel}
              </span>
              <span className="text-[11px] text-stone-600 font-medium">
                {destination.elevation} · Zona {destination.timezone}
              </span>
            </div>

            <h1 className="font-display text-2xl sm:text-4xl font-bold text-[#1B382B] leading-tight">
              {destination.name}
            </h1>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm text-stone-600">
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-1 font-semibold text-stone-900">
                  <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                  <span>{destination.rating}</span>
                  <span className="text-stone-500 font-normal underline cursor-pointer ml-1">
                    ({destination.reviewCount} ulasan Balai)
                  </span>
                </div>

                <span className="text-stone-300 hidden sm:inline">·</span>

                <div className="flex items-center gap-1.5 text-stone-700 font-medium">
                  <MapPin className="w-4 h-4 text-[#C25336] shrink-0" />
                  <span>{destination.location}</span>
                </div>

                <span className="text-stone-300 hidden sm:inline">·</span>

                <span className="text-stone-500 font-mono text-xs">
                  {destination.coordinates}
                </span>
              </div>

              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#1B382B] bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
                <span>{destination.parkAuthority}</span>
              </div>
            </div>
          </div>

          {/* Photo Gallery Mosaic (Template 1 Luxury Hotel / Tour Style) */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 rounded-2xl overflow-hidden bg-stone-200">
            {/* Big Main Image (Left 7 Cols) */}
            <div className="md:col-span-7 relative aspect-[4/3] md:aspect-auto md:h-[400px] overflow-hidden bg-stone-900 group">
              {!imageError ? (
                <img
                  src={gallery[activePhotoIdx]}
                  alt={destination.name}
                  onError={() => setImageError(true)}
                  className="w-full h-full object-cover transition-all duration-500 group-hover:scale-102"
                />
              ) : (
                <DestinationArt destId={destination.id} />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent pointer-events-none" />
              <div className="absolute bottom-3 left-3 bg-black/60 backdrop-blur-md px-3 py-1 rounded-full text-white text-xs font-medium border border-white/20">
                Foto {activePhotoIdx + 1} dari {gallery.length}
              </div>
              <div className="absolute bottom-3 right-3 flex items-center gap-1.5 bg-black/60 backdrop-blur-md px-3 py-1 rounded-full text-white text-xs font-medium border border-white/20">
                <Camera className="w-3.5 h-3.5 text-stone-300" />
                <span>Foto Asli Dokumentasi Balai</span>
              </div>
            </div>

            {/* 4 Thumbnails Mosaic (Right 5 Cols) */}
            <div className="md:col-span-5 grid grid-cols-2 gap-3">
              {gallery.slice(1, 5).map((photoUrl, idx) => {
                const photoActualIndex = idx + 1;
                const isActive = activePhotoIdx === photoActualIndex;
                return (
                  <div
                    key={idx}
                    onClick={() => {
                      sound.tap();
                      setImageError(false);
                      setActivePhotoIdx(photoActualIndex);
                    }}
                    className={`relative aspect-[4/3] md:h-[194px] overflow-hidden bg-stone-900 cursor-pointer rounded-lg border-2 transition-all ${
                      isActive ? 'border-[#C25336] ring-2 ring-[#C25336]/40' : 'border-transparent hover:opacity-90'
                    }`}
                  >
                    <img
                      src={photoUrl}
                      alt={`${destination.shortName} thumbnail ${idx + 1}`}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-black/10 hover:bg-transparent transition-colors" />
                  </div>
                );
              })}
            </div>
          </div>

          {/* Two-Column Split Layout (Template 1 Split View) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start pt-4">
            
            {/* LEFT COLUMN: Overview, Host Ranger, Inclusions & Guidelines (7 cols) */}
            <div className="lg:col-span-7 space-y-8">
              
              {/* Ranger / Balai Host Card */}
              <div className="flex items-center justify-between p-4 sm:p-5 rounded-2xl bg-white border border-[#E6E0D4] shadow-xs">
                <div className="flex items-center gap-3.5">
                  <div className="relative">
                    <img
                      src={destination.ranger.avatar}
                      alt={destination.ranger.name}
                      className="w-13 h-13 rounded-full object-cover border-2 border-[#1B382B]"
                    />
                    <div className="absolute -bottom-1 -right-1 bg-[#1B382B] text-white p-0.5 rounded-full border border-white">
                      <BadgeCheck className="w-3.5 h-3.5" />
                    </div>
                  </div>
                  <div>
                    <h3 className="font-bold text-sm sm:text-base text-stone-900 flex items-center gap-1.5">
                      <span>Dipandu oleh {destination.ranger.name}</span>
                    </h3>
                    <p className="text-xs text-stone-500 font-medium">
                      {destination.ranger.title} · <span className="font-mono text-[#1B382B]">{destination.ranger.badgeNumber}</span>
                    </p>
                    <p className="text-[11px] text-stone-400 mt-0.5">
                      {destination.ranger.experience} · {destination.ranger.responseTime}
                    </p>
                  </div>
                </div>

                <div className="hidden sm:block text-right">
                  <span className="inline-block text-[10px] font-bold uppercase tracking-wider text-emerald-800 bg-emerald-100 px-2.5 py-1 rounded-full">
                    Ranger Terverifikasi
                  </span>
                </div>
              </div>

              {/* Four Key Highlights Badges */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {destination.highlights.map((hl, i) => (
                  <div key={i} className="flex items-start gap-2.5 p-3 rounded-xl bg-white border border-[#EAE4D9]">
                    <CheckCircle2 className="w-4 h-4 text-[#1B382B] shrink-0 mt-0.5" />
                    <span className="text-xs font-semibold text-stone-700">{hl}</span>
                  </div>
                ))}
              </div>

              {/* Destination Narrative */}
              <div>
                <h3 className="font-display text-xl font-bold text-[#1B382B] mb-2.5">
                  Tentang Destinasi & Pengalaman
                </h3>
                <p className="text-xs sm:text-sm text-stone-600 leading-relaxed font-sans">
                  {destination.description}
                </p>
                <p className="text-xs sm:text-sm text-stone-600 leading-relaxed font-sans mt-2">
                  Kawasan ini berada di bawah perlindungan hukum konservasi nasional Republik Indonesia. Setiap pengunjung berkontribusi langsung pada kelangsungan ekosistem dan ekonomi masyarakat lokal di sekitar balai.
                </p>
              </div>

              {/* Inclusions & Amenities Grid (Template 1 Amenities) */}
              <div>
                <h3 className="font-display text-lg font-bold text-[#1B382B] mb-3">
                  Fasilitas & Inklusi Konservasi Resmi
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="flex items-center gap-3 p-3 rounded-xl bg-white border border-[#EAE4D9]">
                    <FileText className="w-4 h-4 text-[#1B382B] shrink-0" />
                    <div>
                      <span className="text-xs font-bold text-stone-800 block">Surat Izin Masuk (SIMAKSI)</span>
                      <span className="text-[11px] text-stone-500">Izin resmi tercatat di sistem Balai</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 p-3 rounded-xl bg-white border border-[#EAE4D9]">
                    <Shield className="w-4 h-4 text-[#1B382B] shrink-0" />
                    <div>
                      <span className="text-xs font-bold text-stone-800 block">Asuransi PT Jasa Raharja</span>
                      <span className="text-[11px] text-stone-500">Premi perlindungan jiwa & kecelakaan</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 p-3 rounded-xl bg-white border border-[#EAE4D9]">
                    <Users className="w-4 h-4 text-[#1B382B] shrink-0" />
                    <div>
                      <span className="text-xs font-bold text-stone-800 block">Pemandu Lokal Berlisensi</span>
                      <span className="text-[11px] text-stone-500">Edukasi sejarah & interpretasi alam</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 p-3 rounded-xl bg-white border border-[#EAE4D9]">
                    <Clock className="w-4 h-4 text-[#1B382B] shrink-0" />
                    <div>
                      <span className="text-xs font-bold text-stone-800 block">Durasi Jelajah: {destination.duration}</span>
                      <span className="text-[11px] text-stone-500">Waktu terencana sesuai daya dukung</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Guidelines Warning Alert */}
              <div className="flex items-start gap-3 p-4 rounded-2xl bg-amber-50/80 border border-amber-200 text-amber-950">
                <AlertCircle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <span className="text-xs font-bold block">Petunjuk Khusus & Kepatuhan Pengunjung:</span>
                  <p className="text-xs text-amber-900 leading-relaxed">
                    {destination.guidelines}. Pengunjung wajib mematuhi arahan ranger pengawas dan tidak meninggalkan sampah apapun di area konservasi.
                  </p>
                </div>
              </div>

              {/* Weather & Live Condition Card */}
              <div className="p-4 sm:p-5 rounded-2xl bg-white border border-[#E6E0D4] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <span className="text-[10px] uppercase font-bold tracking-wider text-stone-400 block">
                    Kondisi Cuaca Real-Time Lokasi
                  </span>
                  <div className="mt-1 flex items-center gap-2">
                    <span className="font-semibold text-stone-800 text-sm">
                      {destination.location} ({destination.elevation})
                    </span>
                  </div>
                  <span className="text-xs text-stone-500">
                    Data satelit Open-Meteo diperbarui secara langsung.
                  </span>
                </div>

                <div className="shrink-0">
                  <WeatherWidget
                    lat={destination.lat}
                    lng={destination.lng}
                    fallbackTemp={destination.weather.temp}
                    fallbackCondition={destination.weather.condition}
                  />
                </div>
              </div>
            </div>

            {/* RIGHT COLUMN: Floating Reservation Card (Template 1 Booking Box) (5 cols) */}
            <div className="lg:col-span-5">
              <div className="sticky top-20 rounded-3xl bg-white border border-[#E6E0D4] p-5 sm:p-6 shadow-xl space-y-5">
                
                {/* Price Display */}
                <div className="flex items-baseline justify-between pb-4 border-b border-stone-100">
                  <div>
                    <span className="text-[10px] uppercase font-bold tracking-wider text-stone-400 block">
                      Tarif Resmi Balai
                    </span>
                    <div className="flex items-baseline gap-1 mt-0.5">
                      <span className="font-mono text-2xl sm:text-3xl font-extrabold text-[#1B382B]">
                        Rp {destination.basePrice.toLocaleString('id-ID')}
                      </span>
                      <span className="text-xs text-stone-500 font-medium">/ orang</span>
                    </div>
                  </div>

                  <div className="text-right">
                    <span className="text-[11px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                      Sisa {destination.remainingQuota} tiket
                    </span>
                  </div>
                </div>

                {/* Date Selection */}
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-stone-500 mb-1.5 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-[#1B382B]" />
                    <span>PILIH TANGGAL KUNJUNGAN</span>
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {availableDates.map((d, idx) => {
                      const isSelected = selectedDateIdx === idx;
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => {
                            sound.tap();
                            setSelectedDateIdx(idx);
                          }}
                          className={`p-2.5 rounded-xl border text-left text-xs transition-all cursor-pointer ${
                            isSelected
                              ? 'border-[#1B382B] bg-[#1B382B]/5 text-[#1B382B] font-bold ring-1 ring-[#1B382B]'
                              : 'border-stone-200 hover:bg-stone-50 text-stone-700'
                          }`}
                        >
                          <span className="block">{d.label}</span>
                          <span className="text-[10px] text-stone-400 font-normal block mt-0.5">{d.sub}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Sesi Jam Masuk (Slot Picker) */}
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-stone-500 mb-1.5 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-[#1B382B]" />
                    <span>SESI WAKTU MASUK ({destination.timezone})</span>
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {destination.slots.map((s, idx) => {
                      const isSelected = selectedSlotIndex === idx;
                      const isAvailable = s.left > 0;
                      return (
                        <button
                          key={idx}
                          type="button"
                          disabled={!isAvailable}
                          onClick={() => {
                            sound.tap();
                            setSelectedSlotIndex(idx);
                          }}
                          className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                            isSelected && isAvailable
                              ? 'border-[#C25336] bg-[#C25336]/5 text-[#C25336] font-bold ring-1 ring-[#C25336]'
                              : isAvailable
                              ? 'border-stone-200 hover:bg-stone-50 text-stone-800'
                              : 'border-stone-100 bg-stone-100/50 text-stone-400 cursor-not-allowed opacity-50'
                          }`}
                        >
                          <span className="block font-mono text-xs font-bold">
                            {s.time} {destination.timezone}
                          </span>
                          <span className="text-[10px] block mt-0.5">
                            {isAvailable ? `Sisa ${s.left} tiket` : 'Kuota Penuh'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Guests Stepper */}
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-stone-500 mb-1.5 flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-[#1B382B]" />
                    <span>JUMLAH PENGUNJUNG</span>
                  </label>
                  <div className="flex items-center justify-between p-3 rounded-xl border border-stone-200 bg-stone-50">
                    <div>
                      <span className="text-xs font-bold text-stone-800 block">Pengunjung Resmi</span>
                      <span className="text-[11px] text-stone-400">Maksimal 6 tiket per NIK</span>
                    </div>

                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          sound.tap();
                          setGuests(Math.max(1, guests - 1));
                        }}
                        disabled={guests <= 1}
                        className="w-8 h-8 rounded-full border border-stone-300 bg-white hover:bg-stone-100 disabled:opacity-40 flex items-center justify-center font-bold text-sm text-stone-700 cursor-pointer"
                      >
                        -
                      </button>
                      <span className="font-mono text-sm font-bold text-stone-900 w-4 text-center">
                        {guests}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          sound.tap();
                          setGuests(Math.min(6, currentSlot.left || 6, guests + 1));
                        }}
                        disabled={guests >= 6 || guests >= (currentSlot.left || 6)}
                        className="w-8 h-8 rounded-full border border-stone-300 bg-white hover:bg-stone-100 disabled:opacity-40 flex items-center justify-center font-bold text-sm text-stone-700 cursor-pointer"
                      >
                        +
                      </button>
                    </div>
                  </div>
                </div>

                {/* Itemized Price Breakdown (Template 1 Signature Detail) */}
                <div className="p-3.5 rounded-2xl bg-stone-50 border border-stone-200/80 space-y-2 text-xs">
                  <div className="flex justify-between text-stone-600">
                    <span>Tiket Masuk ({guests}x Rp {destination.basePrice.toLocaleString('id-ID')})</span>
                    <span className="font-mono font-medium">Rp {baseTotal.toLocaleString('id-ID')}</span>
                  </div>
                  <div className="flex justify-between text-stone-600">
                    <span>Iuran Konservasi Alam ({guests}x)</span>
                    <span className="font-mono font-medium">Rp {conservationFee.toLocaleString('id-ID')}</span>
                  </div>
                  <div className="flex justify-between text-stone-600">
                    <span>Premi Asuransi Jasa Raharja ({guests}x)</span>
                    <span className="font-mono font-medium">Rp {insuranceFee.toLocaleString('id-ID')}</span>
                  </div>
                  <div className="flex justify-between text-stone-600">
                    <span>Biaya Layanan Pintu Masuk</span>
                    <span className="font-mono font-medium">Rp {serviceFee.toLocaleString('id-ID')}</span>
                  </div>
                  <div className="border-t border-stone-200 pt-2 flex justify-between font-bold text-stone-900 text-sm">
                    <span>Total Pembayaran</span>
                    <span className="font-mono text-[#1B382B]">Rp {grandTotal.toLocaleString('id-ID')}</span>
                  </div>
                </div>

                {/* Booking Action Button */}
                <button
                  type="button"
                  disabled={currentSlot.left === 0}
                  onClick={() => {
                    sound.mint();
                    onClose();
                    onBook(destination, currentSlot.time, currentDate.label, guests);
                  }}
                  className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#1B382B] hover:bg-[#142A20] disabled:opacity-40 text-white py-3.5 text-sm font-bold shadow-lg transition-all cursor-pointer"
                >
                  <Ticket className="w-4 h-4" />
                  <span>Lanjut Pemesanan Tiket</span>
                </button>

                {/* Trust guarantee badge */}
                <div className="flex items-center justify-center gap-2 text-[11px] text-stone-400 text-center">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#1B382B]" />
                  <span>Jaminan 100% Kuota Resmi Balai Konservasi</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
