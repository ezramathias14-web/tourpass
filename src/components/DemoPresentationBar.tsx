import React, { useState } from 'react';
import { 
  CheckCircle2, 
  RotateCcw, 
  Compass, 
  Ticket, 
  ShieldCheck, 
  TrendingUp, 
  Sparkles, 
  X,
  ChevronRight,
  ArrowRight,
  ShieldAlert,
  ChevronDown
} from 'lucide-react';
import { sound } from '../utils/sound';
import { SmartPass } from '../data/destinations';
import { AntiCaloSimulator } from './AntiCaloSimulator';

interface Props {
  activeTab: 'explore' | 'wallet' | 'gate' | 'shield' | 'blockchain';
  isBookingOpen: boolean;
  onNavigateTab: (tab: 'explore' | 'wallet' | 'gate' | 'shield' | 'blockchain') => void;
  onTriggerBookingDemo: () => void;
  onResetData: () => void;
  passCount: number;
  onCloseBar: () => void;
  passes: SmartPass[];
  walletAddress: string;
  onDataChanged: () => void;
}

export const DemoPresentationBar: React.FC<Props> = ({
  activeTab,
  isBookingOpen,
  onNavigateTab,
  onTriggerBookingDemo,
  onResetData,
  passCount,
  onCloseBar,
  passes,
  walletAddress,
  onDataChanged
}) => {
  const [showSimulator, setShowSimulator] = useState(false);

  // Determine current active step number (1 to 4)
  let currentStepNum = 1;
  if (isBookingOpen) {
    currentStepNum = 2;
  } else if (activeTab === 'wallet') {
    currentStepNum = 3;
  } else if (activeTab === 'shield' || activeTab === 'blockchain') {
    currentStepNum = 4;
  } else if (activeTab === 'gate') {
    currentStepNum = 3;
  }

  const steps = [
    {
      num: 1,
      title: '1. Jelajah Destinasi',
      sub: 'Google Maps Satelit & Kuota',
      icon: Compass,
      isActive: currentStepNum === 1,
      action: () => {
        sound.tap();
        onNavigateTab('explore');
        setTimeout(() => {
          const el = document.getElementById('archipelago-map') || document.getElementById('destinations-grid');
          if (el) {
            const y = el.getBoundingClientRect().top + window.pageYOffset - 140;
            window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
          }
        }, 100);
      }
    },
    {
      num: 2,
      title: '2. Pesan Tiket Anti-Bot',
      sub: 'Validasi NIK & Verifikasi Manusia',
      icon: Ticket,
      isActive: currentStepNum === 2,
      action: () => {
        sound.mint();
        onTriggerBookingDemo();
      }
    },
    {
      num: 3,
      title: '3. Tiket Terikat NIK',
      sub: `QR Dinamis & Alih Nama (${passCount})`,
      icon: ShieldCheck,
      isActive: currentStepNum === 3,
      action: () => {
        sound.tap();
        onNavigateTab('wallet');
      }
    },
    {
      num: 4,
      title: '4. Pusat Anti-Calo',
      sub: 'Cek Tiket, Serangan Bot & Lapor',
      icon: TrendingUp,
      isActive: currentStepNum === 4,
      action: () => {
        sound.tap();
        onNavigateTab('shield');
      }
    }
  ];

  const handleNextStep = () => {
    sound.tap();
    if (currentStepNum === 1) {
      onTriggerBookingDemo();
    } else if (currentStepNum === 2) {
      onNavigateTab('wallet');
    } else if (currentStepNum === 3) {
      onNavigateTab('shield');
    } else {
      onNavigateTab('explore');
    }
  };

  return (
    <div className="w-full bg-gradient-to-r from-[#10241B] via-[#143224] to-[#1B402F] text-white border-b border-emerald-700/60 shadow-lg">
      <div className="mx-auto max-w-7xl px-3 sm:px-6 py-2">
        {/* Top Header of the Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-1.5 border-b border-white/10">
          <div className="flex items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 bg-emerald-500/20 text-emerald-300 font-bold px-2.5 py-0.5 rounded-full text-[11px] border border-emerald-400/30">
              <Sparkles className="w-3.5 h-3.5 text-emerald-300" />
              <span>Panduan Demo Tugas Kuliah</span>
            </span>
            <span className="text-white/80 hidden md:inline text-[11px]">
              Alur 4 tahap presentasi sistem tiket anti-calo berbasis smart contract:
            </span>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-auto">
            <button
              type="button"
              onClick={() => {
                sound.tap();
                setShowSimulator(!showSimulator);
              }}
              className={`flex items-center gap-1 text-[11px] font-bold px-3 py-1 rounded-lg border transition-all cursor-pointer ${
                showSimulator
                  ? 'bg-rose-600 border-rose-400 text-white'
                  : 'bg-rose-500/20 border-rose-400/50 text-rose-100 hover:bg-rose-500/35'
              }`}
              title="Uji serangan calo langsung ke server"
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>Simulasi Anti-Calo</span>
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showSimulator ? 'rotate-180' : ''}`} />
            </button>

            <button
              type="button"
              onClick={handleNextStep}
              className="flex items-center gap-1 text-[11px] font-bold text-white bg-emerald-700 hover:bg-emerald-600 px-3 py-1 rounded-lg border border-emerald-500/40 transition-all cursor-pointer shadow-xs"
              title="Lanjut ke langkah presentasi berikutnya"
            >
              <span>Langkah Berikutnya</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => {
                sound.tap();
                onResetData();
              }}
              className="flex items-center gap-1.5 text-[11px] text-white/90 hover:text-white bg-white/10 hover:bg-white/20 px-2.5 py-1 rounded-lg border border-white/15 transition-all cursor-pointer font-medium"
              title="Kembalikan semua tiket dan transaksi ke kondisi awal untuk presentasi ulang"
            >
              <RotateCcw className="w-3 h-3 text-emerald-300" />
              <span>Reset Data Demo</span>
            </button>

            <button
              type="button"
              onClick={() => {
                sound.tap();
                onCloseBar();
              }}
              className="flex items-center gap-1 text-[11px] text-emerald-300 hover:text-emerald-100 bg-black/20 hover:bg-black/40 px-2 py-1 rounded-lg transition-colors cursor-pointer"
              title="Tutup pita panduan demo"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* 4 Interactive Step Buttons */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2 pt-1.5">
          {steps.map((s) => {
            const Icon = s.icon;
            return (
              <button
                key={s.num}
                type="button"
                onClick={s.action}
                className={`flex items-start gap-2.5 p-2 rounded-xl text-left transition-all cursor-pointer border ${
                  s.isActive
                    ? 'bg-emerald-500/25 border-emerald-400 text-white shadow-xs ring-2 ring-emerald-400/70 scale-[1.01]'
                    : 'bg-white/5 border-white/10 hover:bg-white/15 text-white/90 hover:text-white'
                }`}
              >
                <div className={`mt-0.5 p-1.5 rounded-lg shrink-0 ${
                  s.isActive ? 'bg-emerald-500 text-slate-950 font-bold shadow-xs' : 'bg-white/10 text-emerald-300'
                }`}>
                  <Icon className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-bold text-xs leading-tight truncate">
                      {s.title}
                    </span>
                    {s.isActive && (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                    )}
                  </div>
                  <span className="text-[10px] text-white/70 block truncate mt-0.5">
                    {s.sub}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Simulasi serangan calo terhadap server asli */}
        {showSimulator && (
          <div className="mt-2 pt-2 border-t border-white/10">
            <AntiCaloSimulator passes={passes} walletAddress={walletAddress} onDataChanged={onDataChanged} />
          </div>
        )}
      </div>
    </div>
  );
};
