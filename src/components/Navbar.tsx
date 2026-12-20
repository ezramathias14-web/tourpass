import React, { useState } from 'react';
import { BrandLogo } from './BrandLogo';
import { 
  ArrowRight, 
  ChevronDown, 
  Ticket, 
  Shield, 
  Volume2, 
  VolumeX, 
  RefreshCw, 
  History,
  CheckCircle2,
  Database,
  ShieldCheck
} from 'lucide-react';
import { sound } from '../utils/sound';

interface Props {
  activeTab: 'explore' | 'wallet' | 'gate' | 'shield' | 'blockchain';
  setActiveTab: (tab: 'explore' | 'wallet' | 'gate' | 'shield' | 'blockchain') => void;
  passCount: number;
  userName: string;
  userAddress: string;
  walletAddress: string;
  walletMode?: 'demo' | 'metamask';
  balanceMatic: number;
  network: string;
  onOpenWalletModal: () => void;
  onOpenOrders: () => void;
  soundMuted: boolean;
  onToggleSound: () => void;
  onResetData: () => void;
  onQuickBook: () => void;
}

export const Navbar: React.FC<Props> = ({
  activeTab,
  setActiveTab,
  passCount,
  userName,
  walletAddress,
  walletMode = 'demo',
  balanceMatic,
  network,
  onOpenWalletModal,
  onOpenOrders,
  soundMuted,
  onToggleSound,
  onResetData,
  onQuickBook
}) => {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="w-full bg-[#F8F6F0]/95 backdrop-blur-md border-b border-[#EAE4D9] transition-all">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-20 items-center justify-between">
          {/* Left: Brand Logo & Wordmark */}
          <button
            type="button"
            onClick={() => {
              sound.tap();
              setActiveTab('explore');
            }}
            className="flex items-center gap-2 cursor-pointer focus:outline-none group text-left"
          >
            <BrandLogo size={34} showText={true} imgClassName="h-[27px] w-auto sm:h-[34px]" />
          </button>

          {/* Center: Buyer Navigation Links (separated from officer gate scanner) */}
          <nav className="hidden xl:flex items-center gap-6 2xl:gap-8 text-sm font-medium text-slate-700 whitespace-nowrap">
            <button
              type="button"
              onClick={() => {
                sound.tap();
                setActiveTab('explore');
              }}
              className={`relative py-2 transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                activeTab === 'explore'
                  ? 'text-slate-900 font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span>Explore</span>
              {activeTab === 'explore' && (
                <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#D96549] rounded-full" />
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                sound.tap();
                setActiveTab('wallet');
              }}
              className={`relative py-2 transition-colors cursor-pointer flex items-center gap-1.5 shrink-0 whitespace-nowrap ${
                activeTab === 'wallet'
                  ? 'text-slate-900 font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Ticket className="w-4 h-4 text-[#244436]" />
              <span>Tiket Saya</span>
              {passCount > 0 && (
                <span className="ml-1 rounded-full bg-[#D96549] text-white text-[10px] font-bold px-1.5 py-0.2 tabular-nums">
                  {passCount}
                </span>
              )}
              {activeTab === 'wallet' && (
                <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#D96549] rounded-full" />
              )}
            </button>

            {/* Anti-Calo Center Tab */}
            <button
              type="button"
              onClick={() => {
                sound.tap();
                setActiveTab('shield');
              }}
              className={`relative py-2 transition-colors cursor-pointer flex items-center gap-1.5 shrink-0 whitespace-nowrap ${
                activeTab === 'shield'
                  ? 'text-slate-900 font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ShieldCheck className="w-4 h-4 text-[#D96549]" />
              <span>Anti-Calo</span>
              {activeTab === 'shield' && (
                <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#D96549] rounded-full" />
              )}
            </button>

            {/* Riwayat & Transparansi Tab (previously Buku Besar) */}
            <button
              type="button"
              onClick={() => {
                sound.tap();
                setActiveTab('blockchain');
              }}
              className={`relative py-2 transition-colors cursor-pointer flex items-center gap-1.5 shrink-0 whitespace-nowrap ${
                activeTab === 'blockchain'
                  ? 'text-slate-900 font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Database className="w-4 h-4 text-[#D96549]" />
              <span>Riwayat & Transparansi</span>
              {activeTab === 'blockchain' && (
                <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#D96549] rounded-full" />
              )}
            </button>
          </nav>

          {/* Right: Web3 Wallet & User Menu & Action Pill */}
          <div className="flex items-center gap-2 sm:gap-3">

            {/* Web3 Wallet Pill */}
            <button
              type="button"
              onClick={() => {
                sound.tap();
                onOpenWalletModal();
              }}
              className="flex items-center gap-2 rounded-full border border-[#244436]/20 bg-emerald-50/80 hover:bg-emerald-100 px-3 py-1.5 text-xs font-semibold text-[#1B382B] transition-colors cursor-pointer shadow-2xs"
              title={walletMode === 'metamask' ? 'MetaMask Terhubung (Polygon Amoy)' : 'Dompet Demo Simulasi · Klik untuk hubungkan MetaMask'}
            >
              <span className={`h-2 w-2 rounded-full ${walletMode === 'metamask' ? 'bg-emerald-600 animate-pulse' : 'bg-amber-500'}`} />
              <span className="font-mono text-xs whitespace-nowrap">{walletAddress.slice(0, 5)}...{walletAddress.slice(-4)}</span>
              <span className="hidden xl:inline text-[11px] font-bold text-emerald-800">
                {walletMode === 'metamask' ? `${balanceMatic.toFixed(3)} POL` : 'Simulasi'}
              </span>
            </button>

            {/* User Profile Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  sound.tap();
                  setMenuOpen(!menuOpen);
                }}
                className="flex items-center gap-2 text-xs sm:text-sm font-medium text-slate-700 hover:text-slate-900 py-1.5 px-2.5 rounded-full hover:bg-black/5 transition-colors cursor-pointer"
              >
                <div className="h-7 w-7 rounded-full bg-[#E5DFD5] text-[#244436] font-bold text-xs flex items-center justify-center">
                  EM
                </div>
                <span className="hidden sm:inline font-semibold whitespace-nowrap">{userName}</span>
                <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
              </button>

              {menuOpen && (
                <div className="absolute right-0 mt-2 w-64 rounded-2xl bg-white p-2 shadow-xl border border-[#EAE4D9] z-50 text-xs">
                  <div className="p-3 border-b border-slate-100">
                    <span className="font-bold text-slate-900 block">{userName}</span>
                    <span className="text-slate-500 text-[11px] block">ezra@tourpass.id</span>
                    <div className="mt-2 flex items-center gap-1.5 text-[10px] text-emerald-800 font-semibold bg-emerald-50 px-2 py-1 rounded-md">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span>Wisatawan Terverifikasi NIK</span>
                    </div>
                  </div>

                  <div className="p-1">
                    <button
                      type="button"
                      onClick={() => {
                        sound.tap();
                        setMenuOpen(false);
                        onOpenOrders();
                      }}
                      className="w-full flex items-center gap-2 p-2 rounded-lg text-slate-700 hover:bg-slate-50 cursor-pointer text-left"
                    >
                      <History className="h-4 w-4 text-slate-500" />
                      <span>Riwayat Pemesanan</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        onToggleSound();
                        setMenuOpen(false);
                      }}
                      className="w-full flex items-center gap-2 p-2 rounded-lg text-slate-700 hover:bg-slate-50 cursor-pointer text-left"
                    >
                      {soundMuted ? (
                        <>
                          <VolumeX className="h-4 w-4 text-slate-500" />
                          <span>Nyalakan Efek Suara</span>
                        </>
                      ) : (
                        <>
                          <Volume2 className="h-4 w-4 text-emerald-700" />
                          <span>Matikan Efek Suara</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        sound.tap();
                        setMenuOpen(false);
                        onResetData();
                      }}
                      className="w-full flex items-center gap-2 p-2 rounded-lg text-slate-700 hover:bg-slate-50 cursor-pointer text-left"
                    >
                      <RefreshCw className="h-4 w-4 text-slate-500" />
                      <span>Reset Data Uji</span>
                    </button>
                  </div>

                  {/* Area Khusus Petugas (terpisah dari navigasi pembeli) */}
                  <div className="mt-1 pt-2 border-t border-slate-100 p-1">
                    <span className="px-2 text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                      Area Khusus Petugas
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        sound.tap();
                        setMenuOpen(false);
                        setActiveTab('gate');
                      }}
                      className={`w-full flex items-center justify-between gap-2 p-2 rounded-lg cursor-pointer text-left transition-colors ${
                        activeTab === 'gate'
                          ? 'bg-[#1B382B] text-white font-semibold'
                          : 'bg-amber-50/70 hover:bg-amber-100/70 text-[#1B382B] font-semibold'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <Shield className="h-4 w-4 shrink-0" />
                        <span>Loket Petugas Gerbang</span>
                      </span>
                      <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Signature Pill Button: Pesan Tiket in deep forest green */}
            <button
              type="button"
              onClick={() => {
                sound.mint();
                onQuickBook();
              }}
              className="hidden md:flex xl:hidden 2xl:flex items-center gap-2 whitespace-nowrap rounded-full bg-[#1B382B] hover:bg-[#142A20] text-white px-5 py-2.5 text-xs font-semibold shadow-sm hover:shadow transition-all cursor-pointer"
            >
              <span>Pesan Tiket Masuk</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Compact buyer tab row for tablet & mobile */}
        <div className="xl:hidden -mx-4 px-4 pb-3 flex gap-2 overflow-x-auto text-xs font-semibold">
          {([
            ['explore', 'Explore'],
            ['wallet', `Tiket Saya${passCount ? ` (${passCount})` : ''}`],
            ['shield', 'Anti-Calo'],
            ['blockchain', 'Riwayat & Transparansi']
          ] as const).map(([tab, label]) => (
            <button
              key={tab}
              type="button"
              onClick={() => {
                sound.tap();
                setActiveTab(tab);
              }}
              className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 border cursor-pointer ${
                activeTab === tab
                  ? 'bg-[#1B382B] text-white border-[#1B382B]'
                  : 'bg-white text-slate-700 border-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        {/* Explicit Role Indicator when Officer Mode is active */}
        {activeTab === 'gate' && (
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs text-amber-950">
            <span className="flex items-center gap-1.5 font-semibold">
              <Shield className="h-3.5 w-3.5 text-[#1B382B]" />
              <span>Sedang berada di Mode Khusus Petugas Gerbang (terpisah dari menu wisatawan)</span>
            </span>
            <button
              type="button"
              onClick={() => {
                sound.tap();
                setActiveTab('explore');
              }}
              className="font-bold text-[#1B382B] hover:underline cursor-pointer"
            >
              Keluar ke Mode Pembeli →
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
