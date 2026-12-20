import React from 'react';

interface Props {
  size?: number; // tinggi logo dalam px
  className?: string;
  showText?: boolean;
  imgClassName?: string; // mis. ukuran berbeda di layar kecil
  onDark?: boolean; // beri alas putih agar ikon terbaca di latar gelap
}

const ICON = { src: '/assets/brand/tourpass-icon.webp', ratio: 380 / 423 };
const FULL = { src: '/assets/brand/tourpass-logo.webp', ratio: 1692 / 423 };

export const BrandLogo: React.FC<Props> = ({ size = 32, className = '', showText = false, imgClassName = '', onDark = false }) => {
  const logo = showText ? FULL : ICON;
  return (
    <span
      className={`inline-flex shrink-0 select-none items-center ${onDark ? 'rounded-lg bg-white p-1' : ''} ${className}`}
    >
      <img
        src={logo.src}
        alt="TourPass"
        width={Math.round(size * logo.ratio)}
        height={size}
        draggable={false}
        className={`max-w-none ${imgClassName}`}
      />
    </span>
  );
};
