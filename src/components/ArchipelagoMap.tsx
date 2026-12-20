import React, { Suspense, lazy, useMemo, useState, useEffect } from 'react';
import { DESTINATIONS, Destination } from '../data/destinations';
import { 
  APIProvider, 
  Map, 
  AdvancedMarker, 
  Pin,
  InfoWindow,
  useMap
} from '@vis.gl/react-google-maps';
import { 
  Compass, 
  RotateCcw, 
  Clock, 
  Thermometer, 
  ArrowRight,
  Mountain,
  Landmark,
  Waves,
  Trees,
  Layers,
  Map as MapIcon,
  MapPin,
  Ticket,
  Camera,
  Sparkles,
  ShieldCheck,
  AlertCircle
} from 'lucide-react';
import { sound } from '../utils/sound';

const RealMap = lazy(() => import('./RealMap').then((m) => ({ default: m.RealMap })));

interface Props {
  destinations?: Destination[];
  onSelectDestination: (dest: Destination) => void;
  onBookDestination: (dest: Destination) => void;
}

// Controller to smoothly fly the Google Map camera to a target
const MapController: React.FC<{ selectedDest: Destination | null; zoom: number }> = ({ selectedDest, zoom }) => {
  const map = useMap();
  useEffect(() => {
    if (map && selectedDest) {
      map.panTo({ lat: selectedDest.lat, lng: selectedDest.lng });
      map.setZoom(zoom);
    }
  }, [map, selectedDest, zoom]);
  return null;
};

export const ArchipelagoMap: React.FC<Props> = ({
  destinations = DESTINATIONS,
  onSelectDestination,
  onBookDestination
}) => {
  const [selectedId, setSelectedId] = useState<string>('uluwatu');
  const [hoveredDest, setHoveredDest] = useState<Destination | null>(null);
  const [activeIslandFilter, setActiveIslandFilter] = useState<string>('all');
  // Key dibaca dari .env (VITE_GOOGLE_MAPS_API_KEY); tanpa key, dipakai peta OpenStreetMap/satelit Esri
  const apiKey: string = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';
  const [viewMode, setViewMode] = useState<'google' | 'open'>(apiKey ? 'google' : 'open');
  const [mapType, setMapType] = useState<'hybrid' | 'roadmap'>('roadmap');
  const [zoomLevel, setZoomLevel] = useState<number>(7);
  const [resetKey, setResetKey] = useState<number>(0);
  const [infoWindowOpen, setInfoWindowOpen] = useState<boolean>(true);

  const selectedDest = destinations.find((d) => d.id === selectedId) || destinations[0];

  const visibleDestinations = useMemo(
    () => destinations.filter((d) => activeIslandFilter === 'all' || d.island === activeIslandFilter),
    [destinations, activeIslandFilter]
  );

  const islands = [
    { key: 'all', label: 'Seluruh Nusantara' },
    { key: 'Jawa', label: 'Jawa' },
    { key: 'Bali', label: 'Bali' },
    { key: 'Nusa Tenggara', label: 'Nusa Tenggara' },
    { key: 'Papua', label: 'Papua' },
  ];

  const handleSelectPin = (dest: Destination) => {
    sound.tap();
    setSelectedId(dest.id);
    setInfoWindowOpen(true);
    setZoomLevel(8);
  };

  const handleReset = () => {
    sound.tap();
    setZoomLevel(5);
    setResetKey((k) => k + 1);
    setSelectedId('borobudur');
    setActiveIslandFilter('all');
    setInfoWindowOpen(true);
  };

  const getCategoryIcon = (category: Destination['category']) => {
    switch (category) {
      case 'heritage':
        return <Landmark className="h-3.5 w-3.5" />;
      case 'volcano':
        return <Mountain className="h-3.5 w-3.5" />;
      case 'marine':
        return <Waves className="h-3.5 w-3.5" />;
      case 'nature':
      case 'culture':
      default:
        return <Trees className="h-3.5 w-3.5" />;
    }
  };

  return (
    <section id="archipelago-map" className="relative scroll-mt-36 overflow-hidden rounded-3xl bg-white border border-slate-200 shadow-xl p-6 sm:p-8 mb-12">
      {/* Section Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-800">
            <Compass className="h-4 w-4" />
            <span>Peta Distribusi Geografis Destinasi Nusantara</span>
          </div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight mt-1">
            Sebaran Situs Konservasi & Cagar Budaya
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 mt-1 max-w-2xl leading-relaxed">
            Klik pin lokasi pada peta untuk melihat foto asli tempat wisata, kondisi cuaca, ketinggian, dan memesan tiket langsung.
          </p>
        </div>

        {/* Island Filters & Mode Switcher */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Pilihan penyedia peta: hanya bila Google Maps API key tersedia */}
          {apiKey && <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200">
            <button
              type="button"
              onClick={() => {
                sound.tap();
                setViewMode('google');
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                viewMode === 'google'
                  ? 'bg-white text-emerald-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <MapIcon className="h-3.5 w-3.5 text-emerald-700" />
              <span>Google Maps</span>
            </button>
            <button
              type="button"
              onClick={() => {
                sound.tap();
                setViewMode('open');
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                viewMode === 'open'
                  ? 'bg-white text-emerald-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Layers className="h-3.5 w-3.5 text-emerald-700" />
              <span>OpenStreetMap</span>
            </button>
          </div>}

          {/* Island Filter Tabs */}
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200">
            {islands.map((isl) => (
              <button
                key={isl.key}
                type="button"
                onClick={() => {
                  sound.tap();
                  setActiveIslandFilter(isl.key);
                }}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-lg transition-all ${
                  activeIslandFilter === isl.key
                    ? 'bg-emerald-800 text-white shadow-sm font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {isl.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main Map Box & Detail Spotlight Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Map Box */}
        <div className="lg:col-span-8 relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 p-2 shadow-inner min-h-[480px] sm:min-h-[540px] flex flex-col justify-between">
          {/* Top Status Overlay on Map */}
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 text-xs mb-2 px-1">
            <div className="flex items-center gap-2 rounded-lg bg-white/95 backdrop-blur-md px-3 py-1.5 border border-slate-200 text-slate-700 shadow-sm text-[11px]">
              <span className="h-2 w-2 rounded-full bg-emerald-600 animate-pulse" />
              <span className="font-semibold text-slate-900">Situs Aktif: {selectedDest.shortName}</span>
              <span className="text-slate-300">·</span>
              <span className="font-mono text-slate-500">{selectedDest.coordinates}</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 rounded-lg bg-white/95 backdrop-blur-md p-1 border border-slate-200 shadow-sm text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    sound.tap();
                    setMapType('hybrid');
                  }}
                  className={`px-2 py-0.5 rounded font-medium transition-all ${
                    mapType === 'hybrid'
                      ? 'bg-emerald-800 text-white font-bold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Satelit
                </button>
                <button
                  type="button"
                  onClick={() => {
                    sound.tap();
                    setMapType('roadmap');
                  }}
                  className={`px-2 py-0.5 rounded font-medium transition-all ${
                    mapType === 'roadmap'
                      ? 'bg-emerald-800 text-white font-bold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Peta Jalan
                </button>
              </div>

              <a
                href={`https://www.google.com/maps/search/?api=1&query=${selectedDest.lat},${selectedDest.lng}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-white/95 backdrop-blur-md border border-slate-200 text-slate-700 hover:text-emerald-800 shadow-sm transition-all"
              >
                <MapPin className="h-3.5 w-3.5" />
                <span>Buka di Google Maps</span>
              </a>

              <button
                type="button"
                onClick={handleReset}
                className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-white/95 backdrop-blur-md border border-slate-200 text-slate-700 hover:text-emerald-800 shadow-sm transition-all"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset Posisi</span>
              </button>
            </div>
          </div>

          {/* View Mode 1: Google Maps with Interactive Rich InfoWindow */}
          {viewMode === 'google' ? (
            <div className="relative flex-1 w-full h-[420px] sm:h-[480px] rounded-xl overflow-hidden border border-slate-200">
              <APIProvider apiKey={apiKey}>
                <Map
                  defaultCenter={{ lat: -5.5, lng: 118.5 }}
                  defaultZoom={5}
                  mapId="DEMO_MAP_ID"
                  mapTypeId={mapType}
                  gestureHandling="greedy"
                  disableDefaultUI={false}
                  className="w-full h-full"
                  internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                >
                  <MapController selectedDest={selectedDest} zoom={zoomLevel} />

                  {destinations.map((dest) => {
                    const isSelected = dest.id === selectedId;
                    const isHovered = hoveredDest?.id === dest.id;
                    const isVisible = activeIslandFilter === 'all' || dest.island === activeIslandFilter;
                    if (!isVisible) return null;

                    return (
                      <AdvancedMarker
                        key={dest.id}
                        position={{ lat: dest.lat, lng: dest.lng }}
                        onClick={() => handleSelectPin(dest)}
                        onMouseEnter={() => setHoveredDest(dest)}
                        onMouseLeave={() => setHoveredDest(null)}
                        title={`${dest.name} · Sisa kuota: ${dest.remainingQuota} tiket · Tarif: Rp ${dest.basePrice.toLocaleString('id-ID')}`}
                      >
                        <Pin
                          background={isHovered ? '#059669' : isSelected ? '#047857' : '#0F261E'}
                          borderColor={isHovered || isSelected ? '#F8FAFC' : '#E2E8F0'}
                          glyphColor="#FFFFFF"
                          scale={isHovered ? 1.35 : isSelected ? 1.3 : 1.0}
                        />
                      </AdvancedMarker>
                    );
                  })}

                  {/* High-Fidelity Clickable InfoWindow with Real Photograph */}
                  {infoWindowOpen && selectedDest && (
                    <InfoWindow
                      position={{ lat: selectedDest.lat, lng: selectedDest.lng }}
                      onCloseClick={() => setInfoWindowOpen(false)}
                      pixelOffset={[0, -38]}
                    >
                      <div className="w-[260px] sm:w-[280px] p-0 font-sans text-slate-800 overflow-hidden rounded-xl bg-white shadow-xl -m-1">
                        {/* Clickable Image Banner */}
                        <div 
                          onClick={() => {
                            sound.tap();
                            onSelectDestination(selectedDest);
                          }}
                          className="relative h-32 w-full overflow-hidden cursor-pointer group bg-slate-900"
                          title="Klik untuk melihat rincian foto & informasi lengkap"
                        >
                          <img
                            src={selectedDest.imageUrl}
                            alt={selectedDest.name}
                            className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                            loading="eager"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
                          
                          <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-emerald-800/90 text-white text-[10px] font-bold tracking-wide backdrop-blur-sm shadow-sm">
                            {selectedDest.categoryLabel}
                          </span>

                          <span className="absolute bottom-2 left-2 text-white text-[11px] font-medium drop-shadow">
                            {selectedDest.elevation}
                          </span>

                          <span className="absolute bottom-2 right-2 text-white/90 text-[10px] bg-black/50 px-1.5 py-0.5 rounded backdrop-blur-xs">
                            {selectedDest.weather.temp}
                          </span>
                        </div>

                        {/* Card Details Body */}
                        <div className="p-3">
                          <h4 
                            onClick={() => {
                              sound.tap();
                              onSelectDestination(selectedDest);
                            }}
                            className="font-bold text-sm text-slate-900 hover:text-emerald-700 cursor-pointer line-clamp-1 leading-snug transition-colors"
                            title={selectedDest.name}
                          >
                            {selectedDest.shortName}
                          </h4>
                          <div className="flex items-center gap-1 text-[11px] text-slate-500 mt-0.5">
                            <MapPin className="w-3 h-3 text-emerald-600 shrink-0" />
                            <span className="truncate">{selectedDest.location}</span>
                          </div>

                          {/* Price & Quota Indicator */}
                          <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-100">
                            <div>
                              <div className="text-[10px] text-slate-400 font-medium">Tiket Resmi</div>
                              <div className="font-bold text-sm text-slate-900 font-mono">
                                Rp {selectedDest.basePrice.toLocaleString('id-ID')}
                              </div>
                            </div>
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 font-bold border border-emerald-200">
                              Sisa {selectedDest.remainingQuota} tiket
                            </span>
                          </div>

                          {/* Direct Action Buttons: "bisa di pencet langsung" */}
                          <div className="grid grid-cols-2 gap-1.5 mt-3">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                sound.tap();
                                onSelectDestination(selectedDest);
                              }}
                              className="w-full py-1.5 px-2 text-xs font-semibold rounded-lg border border-slate-200 text-slate-700 bg-slate-50 hover:bg-slate-100 hover:text-slate-900 transition-colors text-center cursor-pointer"
                            >
                              Lihat Rincian
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                sound.mint();
                                onBookDestination(selectedDest);
                              }}
                              className="w-full py-1.5 px-2 text-xs font-bold rounded-lg text-white bg-emerald-800 hover:bg-emerald-900 transition-colors shadow-sm text-center flex items-center justify-center gap-1 cursor-pointer"
                            >
                              <Ticket className="w-3 h-3" />
                              <span>Pesan Tiket</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    </InfoWindow>
                  )}
                </Map>
              </APIProvider>

              {/* Floating Tooltip for Hovered Pin on Google Maps */}
              {hoveredDest && hoveredDest.id !== selectedId && (
                <div className="absolute bottom-3 left-3 z-20 pointer-events-none bg-slate-900/95 backdrop-blur-md text-white p-2.5 rounded-xl border border-white/20 shadow-xl flex items-center gap-2.5 max-w-xs animate-in fade-in duration-150">
                  <img src={hoveredDest.imageUrl} alt={hoveredDest.shortName} className="w-11 h-11 rounded-lg object-cover shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[10px] text-emerald-400 font-bold uppercase tracking-wider">{hoveredDest.categoryLabel}</div>
                    <div className="font-bold text-xs truncate text-white">{hoveredDest.shortName}</div>
                    <div className="flex items-center gap-2 mt-0.5 text-[11px] text-slate-300">
                      <span className="text-emerald-400 font-semibold font-mono">Sisa {hoveredDest.remainingQuota} tiket</span>
                      <span>·</span>
                      <span className="font-mono text-white">Rp {hoveredDest.basePrice.toLocaleString('id-ID')}</span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* Peta nyata tanpa API key. `isolate` menahan z-index Leaflet agar tidak menutupi header/modal */
            <div className="relative isolate w-full h-[420px] sm:h-[480px] rounded-xl overflow-hidden border border-slate-200">
              <Suspense
                fallback={<div className="flex h-full items-center justify-center text-xs text-slate-500">Memuat peta…</div>}
              >
                <RealMap
                  destinations={visibleDestinations}
                  selectedId={selectedId}
                  mapType={mapType}
                  resetKey={resetKey}
                  onSelect={handleSelectPin}
                  onDetail={(dest) => {
                    sound.tap();
                    onSelectDestination(dest);
                  }}
                  onBook={(dest) => {
                    sound.mint();
                    onBookDestination(dest);
                  }}
                />
              </Suspense>
            </div>
          )}

          {/* Bottom Coordinates Legend */}
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 text-[11px] text-slate-500 border-t border-slate-200/80 pt-2 px-1">
            <div className="flex items-center gap-4">
              <span className="flex items-center gap-1.5 font-medium text-slate-700">
                <span className="h-2 w-2 rounded-full bg-emerald-600" />
                <span>Terpilih: <strong>{selectedDest.name}</strong></span>
              </span>
              <span className="text-slate-400">·</span>
              <span>{selectedDest.province}</span>
            </div>
            <span className="font-mono text-slate-500">
              Koordinat: {selectedDest.coordinates}
            </span>
          </div>
        </div>

        {/* Right Spotlight Detail Card with Real Photograph & Direct Actions */}
        <div className="lg:col-span-4 flex flex-col justify-between rounded-2xl border border-[#E6E0D4] bg-white p-5 shadow-sm">
          <div>
            {/* Real Photograph Banner */}
            <div 
              onClick={() => {
                sound.tap();
                onSelectDestination(selectedDest);
              }}
              className="relative aspect-[16/10] w-full overflow-hidden rounded-xl bg-stone-200 mb-4 cursor-pointer group"
              title="Klik untuk membuka galeri & detail lengkap"
            >
              <img
                src={selectedDest.imageUrl}
                alt={selectedDest.name}
                className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                loading="eager"
              />
              {/* Natural soft bottom gradient */}
              <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/75 via-black/20 to-transparent pointer-events-none" />

              <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5 rounded-lg bg-white/95 backdrop-blur-md px-2.5 py-1 text-[11px] font-bold text-stone-900 border border-stone-200/50 shadow-xs">
                {getCategoryIcon(selectedDest.category)}
                <span>{selectedDest.categoryLabel}</span>
              </div>

              <div className="absolute top-2.5 right-2.5 flex items-center gap-1 rounded-lg bg-white/95 backdrop-blur-md px-2 py-0.5 text-[10px] font-medium text-stone-700 border border-stone-200/50 shadow-xs">
                <Camera className="w-3 h-3 text-[#1B382B]" />
                <span>Foto Asli</span>
              </div>

              <div className="absolute bottom-2.5 left-3 right-3 text-white">
                <span className="text-[11px] text-white/90 font-medium block drop-shadow-sm">
                  {selectedDest.province} · {selectedDest.island}
                </span>
                <h3 className="font-display text-lg font-bold leading-tight !text-white text-white drop-shadow-md">
                  {selectedDest.shortName}
                </h3>
              </div>
            </div>

            {/* Geographic & Weather Metrics */}
            <div className="grid grid-cols-2 gap-2 text-xs mb-3">
              <div className="rounded-xl border border-stone-200 bg-stone-50 p-2.5 shadow-xs">
                <span className="block text-[10px] uppercase font-bold text-stone-500 flex items-center gap-1">
                  <Thermometer className="h-3 w-3 text-[#1B382B]" />
                  Kondisi Cuaca
                </span>
                <span className="mt-1 block font-semibold text-stone-900">
                  {selectedDest.weather.temp} · {selectedDest.weather.condition}
                </span>
              </div>

              <div className="rounded-xl border border-stone-200 bg-stone-50 p-2.5 shadow-xs">
                <span className="block text-[10px] uppercase font-bold text-stone-500 flex items-center gap-1">
                  <Clock className="h-3 w-3 text-[#1B382B]" />
                  Zona Waktu
                </span>
                <span className="mt-1 block font-mono font-semibold text-stone-900">
                  {selectedDest.timezone} (UTC+{selectedDest.timezone === 'WIB' ? '7' : selectedDest.timezone === 'WITA' ? '8' : '9'})
                </span>
              </div>
            </div>

            {/* Quota Progress */}
            <div className="rounded-xl border border-stone-200 bg-stone-50 p-3 text-xs mb-3 shadow-xs">
              <div className="flex justify-between items-center mb-1.5">
                <span className="text-stone-600 font-medium">Sisa Kuota Hari Ini</span>
                <span className="font-mono font-bold text-[#1B382B]">
                  {selectedDest.remainingQuota} / {selectedDest.totalDailyQuota} tiket
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-stone-200">
                <div
                  className="h-full bg-[#1B382B] rounded-full transition-all duration-500"
                  style={{
                    width: `${(selectedDest.remainingQuota / selectedDest.totalDailyQuota) * 100}%`
                  }}
                />
              </div>
            </div>

            {/* Description */}
            <p className="text-xs text-stone-600 line-clamp-3 leading-relaxed mb-4">
              {selectedDest.description}
            </p>
          </div>

          {/* Action Buttons: bisa dipencet langsung */}
          <div className="space-y-2 border-t border-stone-200 pt-3">
            <div className="flex justify-between items-baseline mb-2">
              <span className="text-xs text-stone-500">Tarif Tiket Resmi</span>
              <span className="font-mono text-lg font-bold text-stone-900">
                Rp {selectedDest.basePrice.toLocaleString('id-ID')}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  sound.tap();
                  onSelectDestination(selectedDest);
                }}
                className="flex items-center justify-center gap-1 rounded-xl border border-stone-300 bg-white hover:bg-stone-100 py-2.5 text-xs font-semibold text-stone-800 transition-colors shadow-xs cursor-pointer"
              >
                <span>Lihat Detail</span>
                <ArrowRight className="h-3.5 w-3.5 text-stone-500" />
              </button>

              <button
                type="button"
                onClick={() => {
                  sound.mint();
                  onBookDestination(selectedDest);
                }}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-[#1B382B] hover:bg-[#142A20] py-2.5 text-xs font-bold text-white shadow-sm transition-colors cursor-pointer"
              >
                <Ticket className="h-3.5 w-3.5" />
                <span>Pesan Sekarang</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
