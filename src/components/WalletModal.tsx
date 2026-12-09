import React, { useState } from 'react';
import { 
  X, 
  Wallet, 
  CheckCircle2, 
  Copy, 
  ExternalLink, 
  Coins, 
  ShieldCheck, 
  RefreshCw, 
  Layers, 
  ArrowUpRight,
  Sparkles,
  AlertTriangle
} from 'lucide-react';
import { sound } from '../utils/sound';
import { SMART_CONTRACT } from '../data/blockchain';
import { STABLECOINS, StableBalances, FAUCET_AMOUNTS, formatToken } from '../data/stablecoins';
import { DEPLOYED_CONTRACT_ADDRESS, IS_CONTRACT_DEPLOYED, POLYGON_AMOY, hasInjectedWallet, switchToPolygonAmoy } from '../utils/web3';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  walletAddress: string;
  walletMode?: 'demo' | 'metamask';
  walletChainHex?: string;
  balanceMatic: number;
  stableBalances: StableBalances;
  network: string;
  onSwitchNetwork: (network: string) => void;
  onRequestFaucet: () => void;
  onConnectMetaMask?: () => Promise<string | null>;
  onUseDemoWallet?: () => void;
  passCount: number;
}

export const WalletModal: React.FC<Props> = ({
  isOpen,
  onClose,
  walletAddress,
  walletMode = 'demo',
  walletChainHex = POLYGON_AMOY.chainHex,
  balanceMatic,
  stableBalances,
  network,
  onSwitchNetwork,
  onRequestFaucet,
  onConnectMetaMask,
  onUseDemoWallet,
  passCount
}) => {
  const [copied, setCopied] = useState(false);
  const [faucetLoading, setFaucetLoading] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [walletError, setWalletError] = useState<string | null>(null);

  if (!isOpen) return null;

  const isWrongChain = walletMode === 'metamask' && walletChainHex.toLowerCase() !== POLYGON_AMOY.chainHex;
  const hasWalletExt = hasInjectedWallet();

  const handleCopy = () => {
    navigator.clipboard.writeText(walletAddress);
    setCopied(true);
    sound.tap();
    setTimeout(() => setCopied(false), 2000);
  };

  const handleFaucet = () => {
    sound.mint();
    setFaucetLoading(true);
    setTimeout(() => {
      onRequestFaucet();
      setFaucetLoading(false);
      sound.success();
    }, 1000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
      <div 
        className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs"
        onClick={() => {
          sound.tap();
          onClose();
        }}
      />

      <div className="relative z-10 w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-3xl border border-[#E5DFD5] bg-white p-6 sm:p-7 text-slate-800 shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-900 text-white shadow-xs">
              <Wallet className="h-5 w-5 text-emerald-400" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-display text-lg font-bold text-[#1B382B]">
                  Dompet Web3 Nusantara
                </h3>
                <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                  walletMode === 'metamask'
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-amber-100 text-amber-800'
                }`}>
                  <span className={`h-1.5 w-1.5 rounded-full ${walletMode === 'metamask' ? 'bg-emerald-600 animate-pulse' : 'bg-amber-600'}`} />
                  {walletMode === 'metamask' ? 'MetaMask Terhubung' : 'Mode Simulasi'}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                {walletMode === 'metamask'
                  ? 'Dompet EVM Browser (EIP-1193) · Polygon Amoy Testnet'
                  : 'Dompet Uji Lokal (SQLite) · Hubungkan MetaMask untuk tanda tangan wallet nyata'}
              </p>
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

        {/* Address & Network Info */}
        <div className="mt-5 space-y-4">
          {/* Connection Mode Switcher */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">
                Sumber Penandatangan (Wallet Mode)
              </span>
              {!hasWalletExt && (
                <span className="text-[10px] text-amber-700 font-semibold">
                  MetaMask belum terpasang di browser ini
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setWalletError(null);
                  onUseDemoWallet?.();
                }}
                className={`px-3 py-2 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                  walletMode === 'demo'
                    ? 'border-[#1B382B] bg-[#1B382B] text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                Dompet Demo (Simulasi)
              </button>
              <button
                type="button"
                disabled={connecting}
                onClick={async () => {
                  if (!onConnectMetaMask) return;
                  setConnecting(true);
                  setWalletError(null);
                  const errMsg = await onConnectMetaMask();
                  if (errMsg) setWalletError(errMsg);
                  setConnecting(false);
                }}
                className={`px-3 py-2 rounded-xl border text-xs font-bold transition-all cursor-pointer disabled:opacity-60 ${
                  walletMode === 'metamask'
                    ? 'border-emerald-700 bg-emerald-700 text-white'
                    : 'border-slate-200 bg-white text-slate-800 hover:bg-emerald-50'
                }`}
              >
                {connecting ? 'Menghubungkan…' : walletMode === 'metamask' ? 'MetaMask Aktif ✓' : 'Hubungkan MetaMask'}
              </button>
            </div>
            {walletError && (
              <div className="flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 p-2.5 text-[11px] text-rose-800">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-rose-600" />
                <span>{walletError}</span>
              </div>
            )}
            {isWrongChain && (
              <div className="flex items-center justify-between gap-2 rounded-xl bg-amber-50 border border-amber-200 p-2.5 text-[11px] text-amber-900">
                <span>Jaringan MetaMask saat ini ({walletChainHex}) bukan Polygon Amoy (0x13882).</span>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await switchToPolygonAmoy();
                      setWalletError(null);
                    } catch (e) {
                      setWalletError(e instanceof Error ? e.message : 'Gagal berpindah jaringan.');
                    }
                  }}
                  className="shrink-0 rounded-lg bg-amber-600 hover:bg-amber-700 text-white px-2.5 py-1 font-bold cursor-pointer"
                >
                  Pindah ke Amoy
                </button>
              </div>
            )}
          </div>

          {/* Wallet Address Bar */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">
                Alamat Dompet Pengguna (Signer)
              </span>
              <span className="font-mono text-xs font-bold text-slate-800 block mt-0.5 truncate">
                {walletAddress}
              </span>
            </div>
            <button
              type="button"
              onClick={handleCopy}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-xs text-slate-700 font-semibold cursor-pointer transition-colors shadow-2xs shrink-0"
            >
              {copied ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="text-emerald-700">Tersalin</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-slate-500" />
                  <span>Salin</span>
                </>
              )}
            </button>
          </div>

          {/* Network Selection */}
          <div>
            <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block mb-1.5">
              Pilihan Jaringan Blockchain
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  sound.tap();
                  onSwitchNetwork('Polygon Amoy');
                }}
                className={`flex items-center gap-2 p-3 rounded-xl border text-left cursor-pointer transition-all ${
                  network === 'Polygon Amoy'
                    ? 'border-[#244436] bg-emerald-50/50 shadow-xs ring-1 ring-[#244436]'
                    : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                }`}
              >
                <div className="h-7 w-7 rounded-lg bg-purple-700 text-white font-black text-[10px] flex items-center justify-center shrink-0">
                  POL
                </div>
                <div className="min-w-0">
                  <span className="font-bold text-xs text-slate-900 block truncate">Polygon Amoy</span>
                  <span className="text-[10px] text-slate-500 block">Chain ID: 80002</span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  sound.tap();
                  onSwitchNetwork('Nusantara L2 Rollup');
                }}
                className={`flex items-center gap-2 p-3 rounded-xl border text-left cursor-pointer transition-all ${
                  network === 'Nusantara L2 Rollup'
                    ? 'border-[#244436] bg-emerald-50/50 shadow-xs ring-1 ring-[#244436]'
                    : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                }`}
              >
                <div className="h-7 w-7 rounded-lg bg-emerald-800 text-white font-black text-[10px] flex items-center justify-center shrink-0">
                  NUS
                </div>
                <div className="min-w-0">
                  <span className="font-bold text-xs text-slate-900 block truncate">Nusantara L2</span>
                  <span className="text-[10px] text-slate-500 block">Eco Rollup (Test)</span>
                </div>
              </button>
            </div>
          </div>

          {/* Stablecoin Balances (alat bayar tiket) */}
          <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs">
            <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">
              Saldo Stablecoin · Alat Bayar Tiket
            </span>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {STABLECOINS.map((c) => (
                <div key={c.symbol} className="rounded-xl bg-slate-50 border border-slate-100 p-2.5 min-w-0">
                  <span className={`inline-block rounded px-1.5 py-0.5 text-[9px] font-black text-white ${c.badgeClass}`}>
                    {c.symbol}
                  </span>
                  <span className="font-mono text-sm font-black text-slate-900 block mt-1 truncate">
                    {formatToken(stableBalances[c.symbol], c.symbol).replace(` ${c.symbol}`, '')}
                  </span>
                  <span className="text-[10px] text-slate-400 block truncate">{c.peg}</span>
                </div>
              ))}
            </div>
            <div className="mt-2 flex items-center justify-between text-[10px] text-slate-500">
              <span>Gas (native): <strong className="font-mono text-slate-700">{balanceMatic.toFixed(4)} MATIC</strong></span>
              <span>Gas tiket disponsori Paymaster</span>
            </div>
          </div>

          {/* Smart Pass NFT Count */}
          <div className="rounded-2xl bg-gradient-to-r from-emerald-900 to-[#1B382B] p-4 text-white flex items-center justify-between shadow-sm">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-white/10 flex items-center justify-center backdrop-blur-xs">
                <Layers className="h-5 w-5 text-emerald-300" />
              </div>
              <div>
                <span className="text-xs font-semibold text-emerald-200 block">Koleksi NFT Masuk Anda</span>
                <span className="font-bold text-base">{passCount} Smart Pass ERC-721 Aktif</span>
              </div>
            </div>
            <span className="px-3 py-1 rounded-full bg-white/20 text-xs font-mono font-bold">
              TPASS
            </span>
          </div>

          {/* Account Abstraction & Paymaster Badge */}
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs space-y-1">
            <div className="flex items-center gap-1.5 font-bold text-emerald-900">
              <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>ERC-4337 Paymaster Sponsor Aktif</span>
            </div>
            <p className="text-slate-600 text-[11px] leading-relaxed">
              Pembayaran tiket memakai stablecoin (IDRX, USDC, USDT) sehingga nilainya stabil. Biaya gas disponsori balai, jadi wisatawan cukup memegang stablecoin tanpa perlu MATIC (Gasless Minting).
            </p>
          </div>
        </div>

        {/* Action Faucet */}
        <div className="mt-6 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleFaucet}
            disabled={faucetLoading}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition-all cursor-pointer disabled:opacity-50"
          >
            <Coins className={`w-4 h-4 text-amber-600 ${faucetLoading ? 'animate-spin' : ''}`} />
            <span>{faucetLoading ? 'Mengisi Saldo...' : `Faucet Uji (+${FAUCET_AMOUNTS.IDRX.toLocaleString('id-ID')} IDRX, +${FAUCET_AMOUNTS.USDC} USDC/USDT)`}</span>
          </button>

          {IS_CONTRACT_DEPLOYED ? (
            <a
              href={`${SMART_CONTRACT.explorerBaseUrl}/address/${DEPLOYED_CONTRACT_ADDRESS}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1 text-xs font-semibold text-emerald-800 hover:text-emerald-950"
            >
              <span>Kontrak di PolygonScan</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </a>
          ) : (
            <span className="text-[11px] font-medium text-slate-500">
              Kontrak belum di-deploy (mode simulasi)
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
