import React, { useEffect, useRef, useState } from 'react';
import { SmartPass, Destination } from '../data/destinations';
import { QR } from '../utils/qr';
import { BrandLogo } from './BrandLogo';
import { 
  ShieldCheck, 
  MapPin, 
  Check, 
  Maximize2, 
  RotateCw, 
  Download,
  Calendar,
  Clock,
  User,
  ArrowRight
} from 'lucide-react';
import { sound } from '../utils/sound';
import { ANTI_CALO_RULES, maskNik } from '../data/antiCalo';

interface Props {
  pass: SmartPass;
  destination: Destination;
  onOpenResale: (pass: SmartPass) => void;
  onTransfer: (pass: SmartPass) => void;
  onUnlist: (pass: SmartPass) => void;
  onOpenGateQR: (pass: SmartPass) => void;
  onRefreshHash: (tokenId: number) => void;
}

export const SmartPassTicket: React.FC<Props> = ({
  pass,
  destination,
  onOpenResale,
  onTransfer,
  onUnlist,
  onOpenGateQR,
  onRefreshHash
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [secondsLeft, setSecondsLeft] = useState(15);

  const isRedeemed = pass.status === 'redeemed';
  const qrPayload = `https://tiket.tourpass.id/v1/verify?code=TP-2026-${pass.tokenId}&dest=${destination.id}&gate=01&hash=${pass.securityHash}`;

  // Render QR to canvas
  useEffect(() => {
    if (canvasRef.current) {
      QR.renderToCanvas(canvasRef.current, qrPayload, 172);
    }
  }, [qrPayload]);

  // Rolling security code refresh
  useEffect(() => {
    if (isRedeemed) return;

    const interval = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          onRefreshHash(pass.tokenId);
          return 15;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [isRedeemed, pass.tokenId, onRefreshHash]);

  const handleDownloadTicket = () => {
    sound.mint();
    if (!canvasRef.current) return;
    const link = document.createElement('a');
    link.download = `E-Tiket-TourPass-${destination.shortName.replace(/\s+/g, '-')}-${pass.tokenId}.png`;
    link.href = canvasRef.current.toDataURL('image/png');
    link.click();
  };

  return (
    <div className="w-full max-w-md mx-auto">
      {/* Physical Die-cut Boarding Pass Container */}
      <div 
        className={`relative overflow-hidden rounded-3xl bg-white border border-[#E5DFD5] shadow-xl text-slate-800 transition-all ${
          isRedeemed ? 'opacity-75 saturate-70' : ''
        }`}
      >
        {/* Ticket Header */}
        <div className="bg-[#244436] p-6 text-white relative">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <BrandLogo size={26} onDark />
              <span className="font-bold text-base tracking-tight">E-Tiket Masuk Resmi</span>
            </div>
            <div className="flex items-center gap-1 text-[11px] font-semibold bg-white/15 px-2.5 py-0.5 rounded-full text-emerald-200">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-300" />
              <span>Terverifikasi Balai</span>
            </div>
          </div>

          <h2 className="font-display text-2xl font-bold tracking-tight text-white leading-tight">
            {destination.shortName}
          </h2>

          <div className="flex items-center gap-1.5 text-xs text-emerald-200/90 mt-1">
            <MapPin className="w-3.5 h-3.5 shrink-0 text-[#D96549]" />
            <span>{destination.location}</span>
          </div>

          <div className="text-[11px] text-slate-300/80 mt-1 font-sans">
            {destination.parkAuthority}
          </div>
        </div>

        {/* Ticket Meta Details Grid */}
        <div className="p-6 bg-white">
          <div className="grid grid-cols-2 gap-4 text-xs pb-4 border-b border-slate-100">
            <div>
              <span className="block text-[10px] uppercase font-bold text-slate-400">
                Nama Pengunjung
              </span>
              <span className="font-semibold text-slate-900 block mt-0.5 truncate">
                {pass.holderName}
              </span>
              <span className="text-[10px] text-slate-500 font-mono">
                NIK: {maskNik(pass.holderNik)}
              </span>
              <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 text-[9px] font-bold text-emerald-800">
                <User className="w-2.5 h-2.5" />
                Terikat NIK · Wajib KTP asli
              </span>
            </div>

            <div>
              <span className="block text-[10px] uppercase font-bold text-slate-400">
                Identitas Tiket &amp; NFT
              </span>
              <span className="font-mono font-bold text-slate-900 block mt-0.5">
                Token ID #{pass.tokenId} ({pass.isOnChain ? 'ERC-721 On-Chain' : 'Simulasi ERC-721'})
              </span>
              <span className={`text-[10px] font-semibold block ${pass.isOnChain ? 'text-purple-700' : 'text-amber-700'}`}>
                {pass.isOnChain ? `${pass.network || 'Polygon Amoy'} (On-Chain)` : 'Simulasi Lokal (Off-Chain SQLite)'}
                {pass.chainTokenId ? ` · token kontrak #${pass.chainTokenId}` : ''}
              </span>
              {pass.listPriceOnchain && (
                <span className="mt-0.5 inline-block rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                  Dijual di bursa resmi · {pass.listPriceOnchain}
                </span>
              )}
            </div>

            <div>
              <span className="block text-[10px] uppercase font-bold text-slate-400">
                Kode Registrasi &amp; Hash
              </span>
              <span className="font-mono font-bold text-slate-900 block mt-0.5">
                TP-2026-BRM-{pass.tokenId}
              </span>
              <span className="text-[10px] text-emerald-700 font-semibold">
                Status: {isRedeemed ? 'Sudah Dipakai (Redeemed)' : 'Siap Check-in'}
              </span>
            </div>

            <div>
              <span className="block text-[10px] uppercase font-bold text-slate-400 flex items-center gap-1">
                <Calendar className="w-3 h-3 text-slate-400" />
                Tanggal Kunjungan
              </span>
              <span className="font-semibold text-slate-900 block mt-0.5">
                {pass.visitDate}
              </span>
            </div>

            <div>
              <span className="block text-[10px] uppercase font-bold text-slate-400 flex items-center gap-1">
                <Clock className="w-3 h-3 text-slate-400" />
                Jam Sesi Masuk
              </span>
              <span className="font-mono font-bold text-[#D96549] block mt-0.5">
                {pass.slotTime} {destination.timezone}
              </span>
            </div>
          </div>

          {/* Blockchain Verification Strip */}
          <div className="mt-3 p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 text-[11px] font-mono space-y-1">
            <div className="flex justify-between items-center text-slate-600">
              <span>Status Pencatatan:</span>
              <span className={`font-bold ${pass.isOnChain ? 'text-purple-700' : 'text-amber-700'}`}>
                {pass.isOnChain ? 'On-Chain Polygon Amoy' : 'Simulasi Lokal (Off-Chain)'}
              </span>
            </div>
            <div className="flex justify-between items-center text-slate-600">
              <span>Tx Hash:</span>
              <span className="font-bold text-slate-800">{pass.txHash ? `${pass.txHash.slice(0, 10)}...${pass.txHash.slice(-6)}` : '0x4f82...8c21'}</span>
            </div>
            <div className="flex justify-between items-center text-slate-600">
              <span>Kontrak:</span>
              <span className="text-emerald-800 font-bold">{pass.contractAddress ? `${pass.contractAddress.slice(0, 8)}...` : '0x8920...e391'}</span>
            </div>
          </div>

          <div className="py-2.5 text-[11px] text-slate-600 flex justify-between items-center border-t border-slate-100 mt-2">
            <span>Pos Masuk: <strong>{pass.slotNumber}</strong></span>
            <span className="font-mono text-slate-700">Rp {pass.pricePaid.toLocaleString('id-ID')}</span>
          </div>
        </div>

        {/* Physical Perforation Tear Line with Die-cut notches matching warm cream bg */}
        <div className="relative py-1 bg-white">
          <div className="absolute left-[-16px] top-[-10px] h-6 w-6 rounded-full bg-[#F8F6F0] border-r border-[#E5DFD5]" />
          <div className="absolute right-[-16px] top-[-10px] h-6 w-6 rounded-full bg-[#F8F6F0] border-l border-[#E5DFD5]" />
          <div className="border-b-2 border-dashed border-slate-200 w-full" />
        </div>

        {/* QR Code Gate Area */}
        <div className="p-6 bg-slate-50 flex flex-col items-center text-center">
          <div
            onClick={() => {
              sound.tap();
              onOpenGateQR(pass);
            }}
            className="relative cursor-pointer group bg-white p-3 rounded-2xl shadow-sm border border-slate-200 transition-transform hover:scale-[1.02]"
            title="Klik untuk membuka layar penuh petugas gerbang"
          >
            <canvas ref={canvasRef} className="block rounded-lg" />

            {/* Hover overlay hint */}
            <div className="absolute inset-0 rounded-2xl bg-slate-900/40 backdrop-blur-[1px] opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity text-white text-xs font-semibold gap-1">
              <Maximize2 className="w-4 h-4" />
              <span>Perbesar QR</span>
            </div>

            {/* Stamped seal when redeemed */}
            {isRedeemed && (
              <div className="absolute inset-0 flex items-center justify-center rounded-2xl bg-white/90 backdrop-blur-xs">
                <div className="rotate-[-10deg] rounded-xl border-2 border-slate-600 px-4 py-2 text-center text-slate-800">
                  <span className="block text-sm font-black tracking-widest uppercase">
                    SUDAH DIPAKAI
                  </span>
                  <span className="block font-mono text-[10px] text-slate-600">
                    {pass.redeemedAt || 'GERBANG RESMI'}
                  </span>
                </div>
              </div>
            )}
          </div>

          <div className="mt-3 text-xs text-slate-600 max-w-xs">
            <span className="font-semibold text-slate-800 block">QR Dinamis Terenkripsi</span>
            <span>Tunjukkan kode QR ini ke petugas ranger di pintu masuk pos pemeriksaan.</span>
          </div>

          {!isRedeemed && (
            <div className="mt-2 flex items-center gap-2 text-[11px] font-mono text-slate-500">
              <RotateCw className="w-3 h-3 text-emerald-700 animate-spin" style={{ animationDuration: '6s' }} />
              <span>Rotasi signature tiap {secondsLeft} dtk</span>
            </div>
          )}

          {/* Action Buttons */}
          <div className="grid grid-cols-2 gap-2 w-full mt-4">
            <button
              type="button"
              onClick={() => {
                sound.tap();
                onOpenGateQR(pass);
              }}
              className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-[#244436] hover:bg-[#1A3328] text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>Layar Penuh Gerbang</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadTicket}
              className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold shadow-xs transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Simpan E-Tiket</span>
            </button>
          </div>

          {/* Secondary Resale Option Enforcing Anti-Scalping Smart Contract */}
          {!isRedeemed && (
            <div className="w-full mt-2 pt-2 border-t border-slate-200/80 space-y-1.5">
              <button
                type="button"
                onClick={() => {
                  sound.tap();
                  onOpenResale(pass);
                }}
                className="w-full py-2 px-3 rounded-xl border border-dashed border-[#244436]/40 hover:border-[#244436] bg-white text-[#244436] text-[11px] font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <span>
                  {(pass.transferCount ?? 0) >= ANTI_CALO_RULES.maxTransfersPerTicket
                    ? 'Pengalihan nama sudah dipakai (terkunci)'
                    : 'Alihkan Nama Tiket (maks. harga beli asli)'}
                </span>
              </button>
              <p className="text-[10px] text-slate-500 leading-snug">
                Tiket tidak bisa dijual di atas harga resmi. Tangkapan layar QR otomatis ditolak gerbang.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
