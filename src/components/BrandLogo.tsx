import React from 'react';

interface Props {
  size?: number;
  className?: string;
  showText?: boolean;
}

export const BrandLogo: React.FC<Props> = ({ size = 32, className = '', showText = false }) => {
  return (
    <div className={`inline-flex items-center gap-2 select-none ${className}`}>
      {/* Circular green emblem with compass/ticket motif */}
      <svg
        width={size}
        height={size}
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0"
      >
        <circle cx="18" cy="18" r="18" fill="#244436" />
        {/* Sleek compass rose / exploration needle */}
        <circle cx="18" cy="18" r="11" stroke="#F8F6F0" strokeWidth="1.2" opacity="0.4" />
        <path
          d="M18 10L21 17L18 20L15 17L18 10Z"
          fill="#F8F6F0"
        />
        <path
          d="M18 26L15 19L18 16L21 19L18 26Z"
          fill="#D96549"
        />
        <circle cx="18" cy="18" r="2.2" fill="#244436" stroke="#F8F6F0" strokeWidth="1" />
      </svg>

      {showText && (
        <span className="font-bold text-xl tracking-tight text-slate-900 leading-none">
          <span>tour</span>
          <span className="text-[#D96549]">pass</span>
        </span>
      )}
    </div>
  );
};
