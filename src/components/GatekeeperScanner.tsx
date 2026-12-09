import React, { useState } from 'react';
import { SmartPass, Destination } from '../data/destinations';
import { 
  ShieldCheck, 
  CheckCircle, 
  AlertTriangle, 
  XCircle, 
  Clock, 
  QrCode,
  FileCheck,
  UserCheck
} from 'lucide-react';
import { sound } from '../utils/sound';

import { maskNik } from '../data/antiCalo';
import { api, ApiError } from '../api/client';
import { Web3ActionError } from '../utils/web3';
import { ONCHAIN_ENABLED, redeemTicketOnchain } from '../utils/tourPassOnchain';

interface Props {
  passes: SmartPass[];
  destinations: Destination[];
  onScanned: () => void; // muat ulang data setelah server memproses pemindaian
  walletMode?: 'demo' | 'metamask'; // mode on-chain: dompet MetaMask petugas mengirim redeemTicket
}

interface ScanLog {
  id: string;
  timestamp: string;
  status: 'valid' | 'replay' | 'stale' | 'mismatch';
  message: string;
  ticketCode: string;
  visitor: string;
  txHash?: string;
}

export const GatekeeperScanner: React.FC<Props> = ({ passes, destinations, onScanned, walletMode = 'demo' }) => {
  const useOnchain = ONCHAIN_ENABLED && walletMode === 'metamask';
  const [selectedTokenId, setSelectedTokenId] = useState<number>(passes[0]?.tokenId || 1042);
  const [scanResult, setScanResult] = useState<{
    status: 'valid' | 'replay' | 'stale' | 'mismatch';
    title: string;
    details: string;
    visitor: string;
    seat: string;
    txHash?: string;
  } | null>(null);

  const [logs, setLogs] = useState<ScanLog[]>([
    {
      id: 'log-1',
      timestamp: '05:28 WIB',
      status: 'valid',
      message: 'Masuk Diizinkan · redeemTicket() Berhasil on-chain',
      ticketCode: 'TP-2026-BRM-8490',
      visitor: 'Budi Santoso (NIK: 330812340001)',
      txHash: '0x8192fa09c84e1b765239a04db26f1839e578c90184b25e7910384a29c4819d02'
    }
  ]);

  const currentPass = passes.find((p) => p.tokenId === selectedTokenId) || passes[0];
  const currentDest = destinations.find((d) => d.id === currentPass?.destId) || destinations[0];

  const [scanning, setScanning] = useState(false);

  /**
   * Setiap skenario mengirim data pindaian ke server (/api/gate/scan); server yang memutuskan hasilnya.
   * - valid: QR terbaru + KTP sesuai NIK tiket
   * - stale: kode dari tangkapan layar lama
   * - mismatch: QR terbaru tetapi KTP orang lain (tiket beli dari calo)
   * - replay: memindai ulang tiket yang sudah dipakai
   */
  const handleTestScenario = async (scenario: 'valid' | 'replay' | 'stale' | 'mismatch') => {
    if (!currentPass || scanning) return;
    setScanning(true);
    const nowStr = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) + ' WIB';
    try {
      const fresh = await api.getQr(currentPass.tokenId);
      const code = scenario === 'stale' ? 'SEC-' + Math.random().toString(16).slice(2, 10).toUpperCase() : fresh.code;
      const ktpNik = scenario === 'mismatch' ? '3174' + String(Date.now()).slice(-6) + '010001' : currentPass.holderNik;
      let result = await api.scanGate({ tokenId: currentPass.tokenId, code, ktpNik, precheck: useOnchain });

      // Tiket on-chain: QR & KTP sudah lolos di server → petugas menandatangani redeemTicket di MetaMask
      if (result.status === 'onchain_ready' && result.permit && result.chainTokenId) {
        const redeem = await redeemTicketOnchain({
          chainTokenId: result.chainTokenId,
          destinationId: currentPass.destId,
          visitDate: currentPass.visitDate,
          slotTime: currentPass.slotTime
        });
        result = await api.scanGate({ tokenId: currentPass.tokenId, permit: result.permit, onChainTxHash: redeem.txHash });
      }

      if (result.status === 'onchain_required' || result.status === 'onchain_ready') {
        sound.warning();
        setScanResult({
          status: 'stale',
          title: 'TIKET ON-CHAIN — BUTUH DOMPET PETUGAS',
          details: 'QR & KTP cocok, tetapi tiket ini tercetak di Polygon Amoy. Hubungkan MetaMask petugas loket (mode on-chain) agar redeemTicket dicatat di blockchain.',
          visitor: `Token ID #${currentPass.tokenId} · Token on-chain #${currentPass.chainTokenId ?? '-'}`,
          seat: currentPass.slotNumber
        });
        return;
      }
      const ticketCode = `TP-2026-BRM-${currentPass.tokenId}`;

      if (result.status === 'valid') {
        sound.success();
        setScanResult({
          status: 'valid',
          title: currentPass.isOnChain
            ? 'TIKET SAH — MASUK DIIZINKAN (TERVERIFIKASI ON-CHAIN)'
            : 'TIKET SAH — MASUK DIIZINKAN (TERVERIFIKASI)',
          details: `Wisatawan: ${currentPass.holderName} · ${currentDest.shortName} · QR HMAC & KTP cocok · redeemTicket() tercatat di ${currentPass.isOnChain ? 'Polygon Amoy' : 'riwayat simulasi lokal'}`,
          visitor: `Kode: ${ticketCode} · ${result.isOnChain ? 'Tx Amoy' : 'Ref'}: ${result.txHash?.slice(0, 10)}... · Blok #${result.blockNumber}`,
          seat: currentPass.slotNumber,
          txHash: result.txHash
        });
      } else if (result.status === 'replay') {
        sound.error();
        setScanResult({
          status: 'replay',
          title: 'DITOLAK: TIKET SUDAH DIGUNAKAN (DOUBLE-SPEND)',
          details: `Server menolak: tiket #${currentPass.tokenId} sudah ditukarkan pada ${result.pass?.redeemedAt || '-'}.`,
          visitor: `Token ID #${currentPass.tokenId} · Status: Sudah Terpakai`,
          seat: currentPass.slotNumber
        });
      } else if (result.status === 'stale') {
        sound.warning();
        setScanResult({
          status: 'stale',
          title: 'TANGKAPAN LAYAR (SCREENSHOT) DITOLAK',
          details: `Kode ${code} tidak cocok dengan kode HMAC server untuk 15 detik terakhir. Wajib QR langsung dari aplikasi pemegang.`,
          visitor: `Kode: ${ticketCode} · Signature tidak valid`,
          seat: currentPass.slotNumber
        });
      } else if (result.status === 'mismatch') {
        sound.error();
        setScanResult({
          status: 'mismatch',
          title: 'NIK KTP TIDAK COCOK — INDIKASI TIKET CALO',
          details: `Tiket atas nama ${currentPass.holderName} (${maskNik(currentPass.holderNik)}), KTP yang ditunjukkan ${result.ktpNikMasked}. Masuk ditolak, pengunjung diarahkan ke loket pengaduan.`,
          visitor: `Kode: ${ticketCode} · Tiket TIDAK dihanguskan · Tercatat di Pusat Anti-Calo`,
          seat: currentPass.slotNumber
        });
      }

      const status = result.status === 'not_found' ? 'stale' : (result.status as ScanLog['status']);
      const messages: Record<string, string> = {
        valid: `redeemTicket(#${currentPass.tokenId}) sukses di Blok #${result.blockNumber}`,
        replay: `Ditolak: double-spend (#${currentPass.tokenId})`,
        stale: `Ditolak: signature kedaluwarsa (#${currentPass.tokenId})`,
        mismatch: `Ditolak: KTP ≠ NIK tiket (#${currentPass.tokenId})`
      };
      setLogs((prev) => [
        {
          id: 'log-' + Date.now(),
          timestamp: nowStr,
          status,
          message: messages[status],
          ticketCode,
          visitor: scenario === 'mismatch' ? `Pembawa KTP ${result.ktpNikMasked}` : currentPass.holderName,
          txHash: result.txHash
        },
        ...prev
      ]);
      onScanned();
    } catch (err) {
      sound.error();
      const isChainError = err instanceof Web3ActionError || err instanceof ApiError;
      setScanResult({
        status: 'stale',
        title: err instanceof Web3ActionError ? 'REDEEM ON-CHAIN GAGAL' : isChainError ? 'PEMINDAIAN DITOLAK SERVER' : 'SERVER TIDAK DAPAT DIHUBUNGI',
        details: isChainError ? (err as Error).message : 'Pemindaian tidak dapat diverifikasi. Coba lagi.',
        visitor: '-',
        seat: currentPass.slotNumber
      });
    } finally {
      setScanning(false);
    }
  };

  return (
    <div className="w-full">
      {/* Node Validator Strip */}
      <div className="mb-6 rounded-2xl bg-[#1B382B] text-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-md">
        <div className="flex items-center gap-3">
          <div className="h-3 w-3 rounded-full bg-emerald-400 animate-pulse" />
          <div>
            <span className="font-bold text-xs sm:text-sm block">
              Pos Pemeriksaan Petugas: Gerbang 01 {currentDest.shortName}
            </span>
            <span className="text-[11px] text-emerald-200 font-mono">
              {useOnchain
                ? 'Verifikasi QR Dinamis (HMAC) + KTP · redeemTicket on-chain di Polygon Amoy (MetaMask petugas)'
                : 'Verifikasi QR Dinamis (HMAC) + KTP · Mode Simulasi Lokal (Siap Kontrak Polygon Amoy)'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <span className="px-2.5 py-1 rounded-full bg-white/10 text-[10px] font-mono text-emerald-300">
            {useOnchain ? 'Kontrak: TourPassNFTV2 (Amoy)' : 'Rancangan Kontrak: TourPassNFT.sol'}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">

        {/* Left Column: Ranger Scanner Terminal Viewfinder */}
        <div className="lg:col-span-6 flex justify-center">
          <div className="w-full max-w-sm rounded-[32px] bg-slate-900 border-4 border-slate-800 p-4 shadow-2xl text-white relative overflow-hidden">
            <div className="text-center pb-3 border-b border-white/10">
              <span className="text-[10px] uppercase font-bold tracking-widest text-emerald-400 block">
                TERMINAL PETUGAS GERBANG 01
              </span>
              <span className="text-xs text-slate-300 font-medium">
                {currentDest.shortName} · Pos Retribusi
              </span>
            </div>

            {/* Viewfinder Target */}
            <div className="relative aspect-[3/4] w-full rounded-2xl bg-black/80 my-4 flex items-center justify-center overflow-hidden border border-white/15">
              {/* Scan animation line */}
              <div className="absolute inset-x-0 h-1 bg-emerald-400 shadow-[0_0_12px_#34D399] animate-pulse top-1/2 -translate-y-1/2" />

              <div className="w-48 h-48 border-2 border-emerald-400/60 rounded-2xl relative flex items-center justify-center">
                <QrCode className="w-24 h-24 text-emerald-400/40" />
                <span className="absolute -top-1 -left-1 w-4 h-4 border-t-2 border-l-2 border-emerald-400" />
                <span className="absolute -top-1 -right-1 w-4 h-4 border-t-2 border-r-2 border-emerald-400" />
                <span className="absolute -bottom-1 -left-1 w-4 h-4 border-b-2 border-l-2 border-emerald-400" />
                <span className="absolute -bottom-1 -right-1 w-4 h-4 border-b-2 border-r-2 border-emerald-400" />
              </div>

              {/* Real-time Verdict Overlay */}
              {scanResult && (
                <div className={`absolute inset-0 flex flex-col items-center justify-center p-6 text-center backdrop-blur-md transition-all ${
                  scanResult.status === 'valid'
                    ? 'bg-emerald-950/90 text-white'
                    : 'bg-rose-950/90 text-white'
                }`}>
                  {scanResult.status === 'valid' ? (
                    <CheckCircle className="w-14 h-14 text-emerald-400 mb-2" />
                  ) : (
                    <XCircle className="w-14 h-14 text-rose-400 mb-2" />
                  )}

                  <h3 className="font-bold text-sm tracking-wide leading-tight !text-white text-white drop-shadow-sm">
                    {scanResult.title}
                  </h3>
                  <p className="text-xs text-white/90 mt-2 max-w-[260px]">
                    {scanResult.details}
                  </p>
                  <span className="font-mono text-[11px] bg-black/40 px-3 py-1 rounded-md mt-3 border border-white/20">
                    {scanResult.visitor}
                  </span>

                  <button
                    type="button"
                    onClick={() => setScanResult(null)}
                    className="mt-4 px-4 py-1.5 rounded-full bg-white/20 hover:bg-white/30 text-white font-bold text-xs cursor-pointer"
                  >
                    Tutup & Pindai Ulang
                  </button>
                </div>
              )}
            </div>

            <div className="text-center text-[11px] text-slate-400">
              Arahkan kamera ke QR tiket pengunjung
            </div>
          </div>
        </div>

        {/* Right Column: Scenario Controls, Logs & SOP Checklist */}
        <div className="lg:col-span-6 space-y-4">
          {/* Test Controller Card */}
          <div className="rounded-2xl bg-white border border-[#E5DFD5] p-5 shadow-xs">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3 flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-[#D96549]" />
              <span>Simulasi Uji Skenario Petugas Gerbang</span>
            </div>

            <label className="block mb-3">
              <span className="text-[11px] font-semibold text-slate-600 block mb-1">Tiket yang dipindai</span>
              <select
                value={currentPass?.tokenId ?? ''}
                onChange={(e) => {
                  setSelectedTokenId(Number(e.target.value));
                  setScanResult(null);
                }}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-emerald-700"
              >
                {passes.map((p) => (
                  <option key={p.tokenId} value={p.tokenId}>
                    TP-2026-BRM-{p.tokenId} · {destinations.find((d) => d.id === p.destId)?.shortName} · {p.holderName}
                    {p.status === 'redeemed' ? ' (sudah dipakai)' : ''}
                  </option>
                ))}
              </select>
            </label>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleTestScenario('valid')}
                className="p-3 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-left transition-colors cursor-pointer"
              >
                <CheckCircle className="w-4 h-4 text-emerald-700 mb-1" />
                <span className="font-bold text-xs text-emerald-950 block">1. Tiket Sah</span>
                <span className="text-[10px] text-emerald-800">QR Valid, Masuk Diizinkan</span>
              </button>

              <button
                type="button"
                onClick={() => handleTestScenario('replay')}
                disabled={currentPass?.status !== 'redeemed'}
                className="p-3 rounded-xl border border-rose-300 bg-rose-50 hover:bg-rose-100 text-left transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <XCircle className="w-4 h-4 text-rose-700 mb-1" />
                <span className="font-bold text-xs text-rose-950 block">2. Sudah Dipakai</span>
                <span className="text-[10px] text-rose-800">
                  {currentPass?.status === 'redeemed' ? 'Pindai ulang tiket terpakai' : 'Pindai tiket sah dulu'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleTestScenario('stale')}
                className="p-3 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-left transition-colors cursor-pointer"
              >
                <AlertTriangle className="w-4 h-4 text-amber-700 mb-1" />
                <span className="font-bold text-xs text-amber-950 block">3. Screenshot QR</span>
                <span className="text-[10px] text-amber-800">Kadaluarsa & Ditolak</span>
              </button>

              <button
                type="button"
                onClick={() => handleTestScenario('mismatch')}
                className="p-3 rounded-xl border border-rose-300 bg-rose-50 hover:bg-rose-100 text-left transition-colors cursor-pointer"
              >
                <UserCheck className="w-4 h-4 text-rose-700 mb-1" />
                <span className="font-bold text-xs text-rose-950 block">4. KTP Tidak Cocok</span>
                <span className="text-[10px] text-rose-800">Tiket Beli dari Calo</span>
              </button>
            </div>
          </div>

          {/* Standard Operating Procedure (SOP) Pos Pemeriksaan */}
          <div className="rounded-2xl bg-white border border-[#E5DFD5] p-5 shadow-xs">
            <h3 className="font-bold text-sm text-[#1B382B] flex items-center gap-2 mb-3">
              <FileCheck className="w-4 h-4 text-[#244436]" />
              <span>Standar Operasional Prosedur (SOP) Pos Masuk</span>
            </h3>

            <div className="space-y-2 text-xs text-slate-700">
              <div className="flex items-center gap-2 p-2 rounded-lg bg-slate-50 border border-slate-100">
                <UserCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>Petugas wajib mencocokkan NIK fisik pengunjung dengan data e-tiket.</span>
              </div>
              <div className="flex items-center gap-2 p-2 rounded-lg bg-slate-50 border border-slate-100">
                <CheckCircle className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>Tiket hanya berlaku 1 kali masuk (single entry) pada sesi waktu yang ditentukan.</span>
              </div>
              <div className="flex items-center gap-2 p-2 rounded-lg bg-slate-50 border border-slate-100">
                <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>Pengunjung dilindungi asuransi PT Jasa Raharja Putera selama berada di kawasan.</span>
              </div>
            </div>
          </div>

          {/* Scan Log History */}
          <div className="rounded-2xl bg-white border border-[#E5DFD5] p-5 shadow-xs">
            <div className="flex justify-between items-center mb-3">
              <span className="font-bold text-xs uppercase tracking-wider text-slate-500">
                Log Pemeriksaan Gerbang Terkini
              </span>
              <span className="text-[11px] text-slate-400 font-mono">Real-time</span>
            </div>

            <div className="space-y-2 max-h-40 overflow-y-auto">
              {logs.map((l) => (
                <div
                  key={l.id}
                  className="flex items-center justify-between p-2 rounded-lg bg-slate-50 border border-slate-200/80 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        l.status === 'valid'
                          ? 'bg-emerald-600'
                          : l.status === 'stale'
                          ? 'bg-amber-500'
                          : l.status === 'mismatch'
                          ? 'bg-rose-800'
                          : 'bg-rose-600'
                      }`}
                    />
                    <div className="truncate">
                      <b className="text-slate-900 block text-[11px] truncate">{l.message}</b>
                      <span className="text-[10px] text-slate-500 truncate block">{l.visitor}</span>
                    </div>
                  </div>
                  <span className="font-mono text-[10px] text-slate-400 shrink-0 ml-2">{l.timestamp}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
