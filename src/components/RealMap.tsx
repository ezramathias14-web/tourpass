import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Destination } from '../data/destinations';

interface Props {
  destinations: Destination[]; // hanya destinasi yang lolos filter pulau
  selectedId: string;
  mapType: 'hybrid' | 'roadmap';
  resetKey: number; // naik setiap tombol Reset ditekan
  onSelect: (dest: Destination) => void;
  onDetail: (dest: Destination) => void;
  onBook: (dest: Destination) => void;
}

const ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services';

const buildBaseLayer = (type: Props['mapType']): L.LayerGroup =>
  type === 'roadmap'
    ? L.layerGroup([
        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
          maxZoom: 19,
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        })
      ])
    : L.layerGroup([
        L.tileLayer(`${ESRI}/World_Imagery/MapServer/tile/{z}/{y}/{x}`, {
          maxZoom: 17,
          attribution: 'Citra &copy; Esri, Maxar, Earthstar Geographics'
        }),
        L.tileLayer(`${ESRI}/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}`, { maxZoom: 17 })
      ]);

const pinIcon = (selected: boolean) => {
  const w = selected ? 36 : 28;
  const h = selected ? 46 : 36;
  return L.divIcon({
    className: '',
    iconSize: [w, h],
    iconAnchor: [w / 2, h],
    tooltipAnchor: [0, -h],
    html: `<svg width="${w}" height="${h}" viewBox="0 0 28 36" style="display:block;filter:drop-shadow(0 2px 3px rgba(0,0,0,.45))"><path d="M14 1C6.8 1 1 6.8 1 14c0 9.3 13 21 13 21s13-11.7 13-21C27 6.8 21.2 1 14 1z" fill="${selected ? '#C25336' : '#1B382B'}" stroke="#fff" stroke-width="2"/><circle cx="14" cy="14" r="4.5" fill="#fff"/></svg>`
  });
};

/** Peta dunia nyata (Leaflet): jalan OpenStreetMap atau citra satelit Esri, tanpa API key. */
export const RealMap: React.FC<Props> = ({ destinations, selectedId, mapType, resetKey, onSelect, onDetail, onBook }) => {
  const boxRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const [openId, setOpenId] = useState<string | null>(null); // pin yang kartunya terbuka
  const [popupEl, setPopupEl] = useState<HTMLDivElement | null>(null);
  const openDest = destinations.find((d) => d.id === openId);
  const idsKey = destinations.map((d) => d.id).join(',');
  const viewKey = `${idsKey}|${resetKey}`;

  useEffect(() => {
    if (!boxRef.current) return;
    // Zoom roda mouse baru aktif setelah peta diklik, supaya halaman tetap bisa di-scroll
    const map = L.map(boxRef.current, { scrollWheelZoom: false, minZoom: 3 }).setView([-5.5, 118.5], 5);
    map.on('focus', () => map.scrollWheelZoom.enable());
    map.on('blur', () => map.scrollWheelZoom.disable());
    mapRef.current = map;
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(boxRef.current);
    return () => {
      observer.disconnect();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const layer = buildBaseLayer(mapType).addTo(map);
    return () => {
      layer.remove();
    };
  }, [mapType]);

  // Filter pulau atau Reset: tampilkan semua pin yang terlihat
  useEffect(() => {
    setOpenId(null);
    if (!mapRef.current || destinations.length === 0) return;
    mapRef.current.fitBounds(L.latLngBounds(destinations.map((d) => [d.lat, d.lng])), {
      padding: [50, 60],
      maxZoom: 10
    });
  }, [viewKey]);

  // Kartu foto & harga di atas pin; isinya dirender React lewat portal
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !openDest) return;
    const el = document.createElement('div');
    const popup = L.popup({
      className: 'tourpass-popup',
      offset: [0, -38],
      minWidth: 216,
      maxWidth: 216,
      autoPan: false // posisi sudah diatur saat pin diklik
    })
      .setLatLng([openDest.lat, openDest.lng])
      .setContent(el)
      .openOn(map);
    const handleRemove = () => setOpenId(null);
    popup.on('remove', handleRemove);
    setPopupEl(el);
    return () => {
      popup.off('remove', handleRemove);
      popup.remove();
      setPopupEl(null);
    };
  }, [openDest?.id]);

  // Isi kartu masuk setelah popup dibuat, jadi hitung ulang posisinya
  useEffect(() => {
    if (popupEl) mapRef.current?.eachLayer((layer) => layer instanceof L.Popup && layer.update());
  }, [popupEl]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const markers = L.layerGroup().addTo(map);
    destinations.forEach((dest) => {
      const selected = dest.id === selectedId;
      const label = document.createElement('span');
      label.textContent = selected
        ? dest.shortName
        : `${dest.shortName} · Rp ${dest.basePrice.toLocaleString('id-ID')} · sisa ${dest.remainingQuota} tiket`;
      label.style.fontWeight = '600';
      const marker = L.marker([dest.lat, dest.lng], {
        icon: pinIcon(selected),
        zIndexOffset: selected ? 1000 : 0
      })
        .on('add', (e) => (e.target as L.Marker).getElement()?.setAttribute('aria-label', dest.shortName))
        .on('click', () => {
          onSelectRef.current(dest);
          setOpenId(dest.id);
          // Pin diletakkan di bawah tengah peta supaya kartunya muat di atasnya
          const zoom = Math.max(map.getZoom(), 11);
          const center = map.unproject(map.project([dest.lat, dest.lng], zoom).subtract([0, 130]), zoom);
          map.flyTo(center, zoom, { duration: 1.2 });
        });
      if (dest.id !== openId) marker.bindTooltip(label, { direction: 'top', permanent: selected });
      marker.addTo(markers);
    });
    return () => {
      markers.remove();
    };
  }, [destinations, selectedId, openId]);

  return (
    <>
      <div ref={boxRef} className="h-full w-full" role="region" aria-label="Peta lokasi destinasi wisata" />
      {popupEl &&
        openDest &&
        createPortal(
          <div className="font-sans text-slate-800">
            <button
              type="button"
              onClick={() => onDetail(openDest)}
              className="relative block h-28 w-full cursor-pointer overflow-hidden bg-slate-200"
              aria-label={`Lihat detail ${openDest.shortName}`}
            >
              <img src={openDest.imageUrl} alt={openDest.name} className="h-full w-full object-cover" />
              <span className="absolute bottom-2 left-2 rounded-md bg-emerald-800 px-2 py-0.5 text-[10px] font-bold text-white">
                {openDest.categoryLabel}
              </span>
            </button>
            <div className="p-3">
              <div className="truncate text-sm font-bold text-slate-900">{openDest.shortName}</div>
              <div className="truncate text-[11px] text-slate-500">{openDest.location}</div>
              <div className="mt-2 flex items-center justify-between gap-2">
                <span className="font-mono text-sm font-bold text-slate-900">
                  Rp {openDest.basePrice.toLocaleString('id-ID')}
                  <span className="text-[10px] font-normal text-slate-500"> /org</span>
                </span>
                <span className="text-[10px] font-bold text-emerald-800">Sisa {openDest.remainingQuota}</span>
              </div>
              <div className="mt-2.5 grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => onDetail(openDest)}
                  className="cursor-pointer rounded-lg border border-slate-200 bg-slate-50 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  Detail
                </button>
                <button
                  type="button"
                  onClick={() => onBook(openDest)}
                  className="cursor-pointer rounded-lg bg-emerald-800 py-2 text-xs font-bold text-white hover:bg-emerald-900"
                >
                  Pesan
                </button>
              </div>
            </div>
          </div>,
          popupEl
        )}
    </>
  );
};
