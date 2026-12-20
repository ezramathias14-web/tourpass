import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Destination } from '../data/destinations';

interface Props {
  destinations: Destination[]; // hanya destinasi yang lolos filter pulau
  selectedId: string;
  mapType: 'hybrid' | 'roadmap';
  resetKey: number; // naik setiap tombol Reset ditekan
  onSelect: (dest: Destination) => void;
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
export const RealMap: React.FC<Props> = ({ destinations, selectedId, mapType, resetKey, onSelect }) => {
  const boxRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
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
    if (!mapRef.current || destinations.length === 0) return;
    mapRef.current.fitBounds(L.latLngBounds(destinations.map((d) => [d.lat, d.lng])), {
      padding: [50, 60],
      maxZoom: 10
    });
  }, [viewKey]);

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
      L.marker([dest.lat, dest.lng], {
        icon: pinIcon(selected),
        zIndexOffset: selected ? 1000 : 0
      })
        .on('add', (e) => (e.target as L.Marker).getElement()?.setAttribute('aria-label', dest.shortName))
        .bindTooltip(label, { direction: 'top', permanent: selected })
        .on('click', () => {
          onSelectRef.current(dest);
          map.flyTo([dest.lat, dest.lng], Math.max(map.getZoom(), 11), { duration: 1.2 });
        })
        .addTo(markers);
    });
    return () => {
      markers.remove();
    };
  }, [destinations, selectedId]);

  return <div ref={boxRef} className="h-full w-full" role="region" aria-label="Peta lokasi destinasi wisata" />;
};
