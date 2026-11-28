import React, { useEffect, useRef, useState } from 'react';
import { SmartPass, Destination } from '../data/destinations';
import { QR } from '../utils/qr';
import { 
  X, 
  RotateCw, 
  Download, 
  Copy, 
  Check, 
  Sun, 
  ShieldCheck, 
  MapPin, 
  User, 
  Ticket 
} from 'lucide-react';
import { sound } from '../utils/sound';

interface Props {
  isOpen: boolean;
  pass: SmartPass | null;
  destination: Destination | null;
  onClose: () => void;
  onForceRefreshHash: (tokenId: number) => void;
}

export const GateQRModal: React.FC<Props> = ({
  isOpen,
  pass,
  destination,
  onClose,
  onForceRefreshHash
}) => {
  if (!isOpen || !pass || !destination) return null;

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [secondsRemaining, setSecondsRemaining] = useState(15);
  const [copied, setCopied] = useState(false);
  const isRedeemed = pass.status === 'redeemed';

  const qrPayload = `https://tiket.tourpass.id/v1/verify?code=TP-2026-${pass.tokenId}&dest=${destination.id}&gate=01&hash=${pass.securityHash}`;

  // Draw large 260px QR code to canvas
  useEffect(() => {
    if (canvasRef.current) {
      QR.renderToCanvas(canvasRef.current, qrPayload, 260);
    }
  }, [qrPayload]);

  // Rolling countdown timer
  useEffect(() => {
    if (isRedeemed) return;

    const timer = setInterval(() => {
      setSecondsRemaining((prev) => {
        if (prev <= 1) {
          onForceRefreshHash(pass.tokenId);
          return 15;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [isRedeemed, pass.tokenId, onForceRefreshHash]);

  const handleDownloadOfflineQR = () => {
    sound.tap();
    if (!canvasRef.current) return;
    const link = document.createElement('a');
    link.download = `QR-Gerbang-TourPass-${destination.shortName.replace(/\s+/g, '-')}-${pass.tokenId}.png`;
    link.href = canvasRef.current.toDataURL('image/png');
    link.click();
    sound.mint();
  };

  const handleCopyPayload = () => {
    navigator.clipboard.writeText(`TP-2026-BRM-${pass.tokenId}`);
    setCopied(true);
    sound.tap();
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
      <div
        className="fixed inset-0 bg-slate-900/70 backdrop-blur-xs"
        onClick={() => {
          sound.tap();
          onClose();
        }}
      />

      <div className="relative z-10 w-full max-w-md rounded-3xl border border-[#E5DFD5] bg-white p-6 shadow-2xl text-slate-800">
        {/* Top Header */}
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-100 text-emerald-800">
              <Ticket className="h-4 w-4" />
            </span>
            <div>
              <span className="block font-bold text-sm text-[#1B382B]">
                Pemeriksaan Gerbang
              </span>
              <span className="block font-mono text-[10px] text-slate-500 font-semibold">
                TP-2026-BRM-{pass.tokenId}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              sound.tap();
              onClose();
            }}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Destination & Visit Details */}
        <div className="mt-4 text-center">
          <h3 className="font-display text-xl font-bold text-slate-900 leading-tight">
            {destination.name}
          </h3>
          <p className="flex items-center justify-center gap-1.5 text-xs text-slate-500 mt-1">
            <MapPin className="h-3.5 w-3.5 text-[#D96549]" />
            <span>{destination.location}</span>
          </p>

          <div className="mt-2.5 inline-flex items-center gap-2 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-semibold text-emerald-800">
            <span>{pass.visitDate}</span>
            <span>·</span>
            <span>SESI {pass.slotTime} {destination.timezone}</span>
          </div>
        </div>

        {/* QR Code Canvas with High Contrast */}
        <div className="mt-5 flex flex-col items-center">
          <div className="relative rounded-2xl bg-white p-3 shadow-md border border-slate-200">
            <canvas ref={canvasRef} className="block rounded-lg" />

            {isRedeemed && (
              <div className="absolute inset-0 flex items-center justify-center rounded-2xl bg-white/90 backdrop-blur-xs">
                <div className="rotate-[-10deg] rounded-xl border-2 border-slate-700 px-4 py-2 text-center text-slate-900">
                  <span className="block text-sm font-black tracking-widest uppercase">
                    SUDAH DIPERIKSA
                  </span>
                  <span className="block font-mono text-[10px] text-slate-600">
                    GERBANG 01
                  </span>
                </div>
              </div>
            )}
          </div>

          {!isRedeemed && (
            <div className="mt-3 flex items-center gap-2 text-xs font-mono text-slate-600">
              <RotateCw className="h-3.5 w-3.5 text-emerald-700 animate-spin" style={{ animationDuration: '6s' }} />
              <span>Pembaruan otomatis tiap {secondsRemaining} detik</span>
            </div>
          )}
        </div>

        {/* Visitor Info Box */}
        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs space-y-1">
          <div className="flex justify-between text-slate-600">
            <span>Nama Pengunjung:</span>
            <strong className="text-slate-900">{pass.holderName}</strong>
          </div>
          <div className="flex justify-between text-slate-600">
            <span>NIK Terdaftar:</span>
            <strong className="text-slate-900 font-mono">{pass.holderNik}</strong>
          </div>
          <div className="flex justify-between text-slate-600">
            <span>Jalur / Pos Masuk:</span>
            <strong className="text-slate-900">{pass.slotNumber}</strong>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleDownloadOfflineQR}
            className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Simpan QR</span>
          </button>

          <button
            type="button"
            onClick={handleCopyPayload}
            className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-[#244436] hover:bg-[#1A3328] text-white text-xs font-semibold cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Tersalin' : 'Salin Kode'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
