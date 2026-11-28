import React, { useState } from 'react';
import { Destination } from '../data/destinations';
import { DestinationArt } from './DestinationArt';
import { WeatherWidget } from './WeatherWidget';
import { MapPin, ArrowRight, Ticket, ShieldCheck, Star, Heart } from 'lucide-react';
import { sound } from '../utils/sound';

interface Props {
  destination: Destination;
  onSelectSlot: (dest: Destination) => void;
  onInstantBook: (dest: Destination) => void;
  onViewDetails: (dest: Destination) => void;
}

export const DestinationCard: React.FC<Props> = ({
  destination,
  onInstantBook,
  onViewDetails
}) => {
  const [imgErr, setImgErr] = useState(false);
  const [isFavorite, setIsFavorite] = useState(false);
  const quotaPercent = Math.round((destination.remainingQuota / destination.totalDailyQuota) * 100);
  const isLow = quotaPercent <= 25;

  const handleFavoriteClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    sound.tap();
    setIsFavorite(!isFavorite);
  };

  return (
    <article className="group flex flex-col justify-between overflow-hidden rounded-3xl bg-white border border-[#E6E0D4] shadow-xs hover:shadow-xl transition-all duration-300">
      {/* Photograph Container (Template 2 Tall Rounded Editorial Card) */}
      <div
        onClick={() => {
          sound.tap();
          onViewDetails(destination);
        }}
        className="relative aspect-[16/11] w-full overflow-hidden bg-stone-100 cursor-pointer"
        title="Klik untuk melihat detail & foto lengkap"
      >
        {!imgErr ? (
          <img
            src={destination.imageUrl}
            alt={destination.name}
            onError={() => setImgErr(true)}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-106"
          />
        ) : (
          <DestinationArt destId={destination.id} />
        )}

        {/* Natural Soft Bottom Gradient for Text Legibility */}
        <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/60 via-black/15 to-transparent pointer-events-none" />

        {/* Top Badges (Template 2 Clean Editorial Style) */}
        <div className="absolute top-3 left-3 right-3 flex items-center justify-between">
          {/* Star Rating Badge in crisp off-white */}
          <div className="flex items-center gap-1 bg-white/95 backdrop-blur-md px-2.5 py-1 rounded-full text-stone-900 text-[11px] font-bold border border-stone-200/60 shadow-sm">
            <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
            <span>{destination.rating}</span>
            <span className="text-stone-500 font-normal text-[10px]">({destination.reviewCount})</span>
          </div>

          {/* Favorite Heart Button */}
          <button
            type="button"
            onClick={handleFavoriteClick}
            className={`w-8 h-8 rounded-full flex items-center justify-center backdrop-blur-md transition-all cursor-pointer shadow-sm ${
              isFavorite
                ? 'bg-rose-500 text-white border border-rose-400'
                : 'bg-white/95 hover:bg-white text-stone-700 hover:text-stone-950 border border-stone-200/60'
            }`}
            aria-label="Simpan destinasi"
          >
            <Heart className={`w-4 h-4 ${isFavorite ? 'fill-white' : ''}`} />
          </button>
        </div>

        {/* Bottom Image Overlay: Category & Quota Pill */}
        <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between text-[11px] pointer-events-none">
          <span className="bg-white/95 backdrop-blur-md px-2.5 py-0.5 rounded-md text-[#1B382B] font-bold text-[11px] border border-stone-200/50 shadow-xs">
            {destination.categoryLabel}
          </span>

          <span className={`px-2.5 py-0.5 rounded-md font-bold text-[10px] shadow-xs ${
            isLow ? 'bg-amber-600 text-white' : 'bg-[#1B382B]/90 text-white'
          }`}>
            {isLow ? `Sisa ${destination.remainingQuota} tiket` : `${destination.remainingQuota} tiket tersisa`}
          </span>
        </div>
      </div>

      {/* Card Content Body */}
      <div className="p-5 flex flex-col flex-1 justify-between">
        <div>
          {/* Location row & Real-Time Weather Widget */}
          <div className="flex items-center justify-between gap-2 mb-2">
            <div className="flex items-center gap-1.5 text-xs text-stone-600 font-medium truncate">
              <MapPin className="w-3.5 h-3.5 text-[#C25336] shrink-0" />
              <span className="truncate">{destination.location}</span>
            </div>

            {/* Small Real-Time Weather Forecast Widget */}
            <WeatherWidget
              lat={destination.lat}
              lng={destination.lng}
              fallbackTemp={destination.weather.temp}
              fallbackCondition={destination.weather.condition}
              align="right"
            />
          </div>

          {/* Destination Heading */}
          <h3
            onClick={() => {
              sound.tap();
              onViewDetails(destination);
            }}
            className="font-serif text-lg sm:text-xl font-bold text-[#1B382B] group-hover:text-[#C25336] transition-colors cursor-pointer leading-snug line-clamp-1"
            title={destination.name}
          >
            {destination.shortName}
          </h3>

          <p className="mt-2 text-xs text-stone-600 line-clamp-2 leading-relaxed font-sans">
            {destination.description}
          </p>

          <div className="mt-2.5 flex items-center gap-1.5 text-[11px] text-stone-500">
            <ShieldCheck className="w-3.5 h-3.5 text-[#244436] shrink-0" />
            <span className="truncate">{destination.parkAuthority}</span>
          </div>
        </div>

        {/* Quota Progress Bar */}
        <div className="mt-4 pt-3 border-t border-stone-100">
          <div className="flex justify-between items-center text-[11px] mb-1.5">
            <span className="text-stone-500 font-medium">Sisa Kuota Hari Ini</span>
            <span className="font-semibold text-stone-800">
              {destination.remainingQuota} / {destination.totalDailyQuota} tiket
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-stone-100">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                isLow ? 'bg-[#C25336]' : 'bg-[#1B382B]'
              }`}
              style={{ width: `${quotaPercent}%` }}
            />
          </div>
        </div>

        {/* Price & Action Buttons */}
        <div className="mt-4 flex items-center justify-between gap-3 pt-1">
          <div>
            <span className="block text-[10px] uppercase font-bold tracking-wider text-stone-400">
              Tarif Resmi Masuk
            </span>
            <div className="font-mono text-base font-bold text-stone-900">
              Rp {destination.basePrice.toLocaleString('id-ID')}
              <span className="text-[10px] font-sans font-normal text-stone-500 ml-1">/org</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                sound.tap();
                onViewDetails(destination);
              }}
              className="p-2.5 rounded-xl border border-stone-300 text-stone-700 hover:bg-stone-50 hover:text-stone-900 transition-colors cursor-pointer"
              title="Lihat Rincian & Foto Lengkap"
              aria-label="Rincian destinasi"
            >
              <ArrowRight className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                sound.mint();
                onInstantBook(destination);
              }}
              disabled={destination.remainingQuota === 0}
              className="flex items-center gap-1.5 rounded-xl bg-[#1B382B] hover:bg-[#142A20] disabled:opacity-40 text-white px-4 py-2.5 text-xs font-semibold shadow-xs hover:shadow transition-all cursor-pointer"
            >
              <Ticket className="w-3.5 h-3.5" />
              <span>Pesan</span>
            </button>
          </div>
        </div>
      </div>
    </article>
  );
};
