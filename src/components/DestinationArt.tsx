import React from 'react';
import { Camera } from 'lucide-react';

interface Props {
  destId: string;
  className?: string;
}

const BACKUP_PHOTOS: Record<string, { url: string; title: string }> = {
  borobudur: {
    url: 'https://images.unsplash.com/photo-1596402184320-417e7178b2cd?auto=format&fit=crop&w=1200&q=85',
    title: 'Candi Borobudur'
  },
  bromo: {
    url: 'https://images.unsplash.com/photo-1588668214407-6ea9a6d8c272?auto=format&fit=crop&w=1200&q=85',
    title: 'Gunung Bromo'
  },
  ijen: {
    url: 'https://images.unsplash.com/photo-1544644181-1484b3fdfc62?auto=format&fit=crop&w=1200&q=85',
    title: 'Kawah Ijen'
  },
  uluwatu: {
    url: 'https://images.unsplash.com/photo-1537996194471-e657df975ab4?auto=format&fit=crop&w=1200&q=85',
    title: 'Pura Luhur Uluwatu'
  },
  komodo: {
    url: 'https://images.unsplash.com/photo-1518548419970-58e3b4079ab2?auto=format&fit=crop&w=1200&q=85',
    title: 'Pulau Padar Komodo'
  },
  rajaampat: {
    url: 'https://images.unsplash.com/photo-1544551763-46a013bb70d5?auto=format&fit=crop&w=1200&q=85',
    title: 'Piaynemo Raja Ampat'
  }
};

export const DestinationArt: React.FC<Props> = ({ destId, className = 'w-full h-full object-cover' }) => {
  const photo = BACKUP_PHOTOS[destId] || BACKUP_PHOTOS.borobudur;

  return (
    <div className={`relative overflow-hidden bg-stone-200 ${className}`}>
      <img
        src={photo.url}
        alt={photo.title}
        loading="lazy"
        className="w-full h-full object-cover"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent pointer-events-none" />
      <div className="absolute bottom-2 left-2 flex items-center gap-1 bg-black/40 backdrop-blur-sm px-2 py-0.5 rounded text-[10px] text-white/90">
        <Camera className="w-3 h-3" />
        <span>Foto Asli Lokasi</span>
      </div>
    </div>
  );
};
