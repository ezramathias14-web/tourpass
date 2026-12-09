import React, { useRef, useState } from 'react';
import { SmartPass, Destination } from '../data/destinations';
import { ANTI_CALO_RULES, maskNik, formatTicketCode } from '../data/antiCalo';
import { validateTransferForm, maxTransferPrice } from '../data/formValidation';
import { X, Lock, AlertTriangle, UserCheck, ArrowRight, ShieldCheck, Store, Loader2 } from 'lucide-react';
import { sound } from '../utils/sound';
import { api } from '../api/client';
import {
  ONCHAIN_ENABLED,
  cancelResaleOnchain,
  listForResaleOnchain,
  polygonAmoyTxUrl,
  transferNameOnchain
} from '../utils/tourPassOnchain';

interface Props {
  pass: SmartPass;
  destination: Destination;
  allPasses: SmartPass[];
  onClose: () => void;
  onConfirmTransfer: (pass: SmartPass, newHolder: { name: string; nik: string }, price: number) => Promise<void>;
  onRejected: () => void; // muat ulang statistik setelah penolakan dicatat
  walletAddress?: string;
  walletMode?: 'demo' | 'metamask';
  onOnchainDone?: (message: string) => void; // aksi on-chain selesai → muat ulang & tutup
}

export const ResaleModal: React.FC<Props> = ({
  pass,
  destination,
  allPasses,
  onClose,
  onConfirmTransfer,
  onRejected,
  walletAddress = '',
  walletMode = 'demo',
  onOnchainDone
}) => {
  // Tiket on-chain + MetaMask: pengalihan & jual-ulang dijalankan oleh smart contract
  const onchainPass = ONCHAIN_ENABLED && walletMode === 'metamask' && Boolean(pass.chainTokenId);
  const [onchainMode, setOnchainMode] = useState<'transfer' | 'resale'>(pass.listPriceOnchain ? 'resale' : 'transfer');
  const [recipientWallet, setRecipientWallet] = useState('');
  const [onchainStep, setOnchainStep] = useState<string | null>(null);

  const facePrice = pass.pricePaid;
  const maxPrice = maxTransferPrice(pass);
  const transfersUsed = pass.transferCount ?? 0;
  const isLocked = transfersUsed >= ANTI_CALO_RULES.maxTransfersPerTicket;

  const [newName, setNewName] = useState('');
  const [newNik, setNewNik] = useState('');
  const [priceInput, setPriceInput] = useState(String(facePrice));
  const [error, setError] = useState<string | null>(null);
  const [priceBlocked, setPriceBlocked] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const submitInFlightRef = useRef(false);

  const price = Number(priceInput) || 0;
  const overCap = price > maxPrice;

  /** Validasi form pengalihan di frontend; server juga menegakkan aturan penuh. */
  const handleSubmit = async () => {
    if (submitInFlightRef.current || submitting) return;
    const result = validateTransferForm({ pass, allPasses, name: newName, nik: newNik, price });
    if (!result.ok) {
      sound.error();
      if (result.code === 'OVERPRICE') setPriceBlocked(true);
      else setError(result.message ?? 'Pengalihan ditolak');
      if (result.kind) {
        api
          .recordRejection(result.kind, result.count, { tokenId: pass.tokenId, detail: result.message })
          .then(onRejected)
          .catch(() => undefined);
      }
      return;
    }
    submitInFlightRef.current = true;
    setSubmitting(true);
    try {
      await onConfirmTransfer(pass, { name: newName.trim(), nik: newNik.trim() }, price);
      sound.mint();
    } catch (err) {
      sound.error();
      if (err instanceof Error && err.message) {
        setError(err.message);
      } else {
        setError('Tidak dapat terhubung ke server TourPass. Coba lagi saat koneksi aktif.');
      }
    } finally {
      submitInFlightRef.current = false;
      setSubmitting(false);
    }
  };

  const runOnchain = async (fn: () => Promise<string>) => {
    if (submitInFlightRef.current || submitting) return;
    submitInFlightRef.current = true;
    setSubmitting(true);
    setError(null);
    try {
      const message = await fn();
      sound.mint();
      onOnchainDone?.(message);
    } catch (err) {
      sound.error();
      setError(err instanceof Error && err.message ? err.message : 'Transaksi on-chain gagal.');
    } finally {
      submitInFlightRef.current = false;
      setSubmitting(false);
      setOnchainStep(null);
    }
  };

  /** transferName: server memeriksa aturan & memberi komitmen NIK → MetaMask → server verifikasi receipt. */
  const handleOnchainTransfer = () => {
    const result = validateTransferForm({ pass, allPasses, name: newName, nik: newNik, price: 0 });
    if (!result.ok) {
      sound.error();
      setError(result.message ?? 'Pengalihan ditolak');
      return;
    }
    const to = recipientWallet.trim() || walletAddress;
    if (!/^0x[a-fA-F0-9]{40}$/.test(to)) {
      setError('Alamat dompet penerima harus alamat EVM 0x… yang valid (atau kosongkan untuk tetap di dompet Anda).');
      return;
    }
    void runOnchain(async () => {
      setOnchainStep('Memeriksa aturan anti-calo di server…');
      const body = { wallet: walletAddress, name: newName.trim(), nik: newNik.trim(), price: 0 };
      const pre = await api.transferPass(pass.tokenId, { ...body, precheck: true });
      if (!pre.commitment || !pre.chainTokenId) throw new Error('Server tidak mengembalikan komitmen identitas.');
      setOnchainStep('Konfirmasi transferName di MetaMask…');
      const tx = await transferNameOnchain(pre.chainTokenId, to, pre.commitment);
      setOnchainStep('Memverifikasi transaksi di server…');
      await api.transferPass(pass.tokenId, { ...body, onChainTxHash: tx.txHash });
      return `Tiket #${pass.tokenId} kini atas nama ${newName.trim()} (transferName on-chain ${tx.txHash.slice(0, 10)}…).`;
    });
  };

  /** listForResale: harga dikonversi ke mUSDC oleh server, kontrak menolak harga di atas harga beli asli. */
  const handleOnchainList = () => {
    if (price <= 0 || overCap) {
      sound.error();
      setPriceBlocked(overCap);
      setError(price <= 0 ? 'Isi harga jual-ulang (lebih dari 0).' : null);
      return;
    }
    void runOnchain(async () => {
      setOnchainStep('Memeriksa harga di server…');
      const pre = await api.listPass(pass.tokenId, { wallet: walletAddress, priceIdr: price, precheck: true });
      if (!pre.priceUnits || !pre.chainTokenId) throw new Error('Server tidak mengembalikan harga on-chain.');
      setOnchainStep(`Konfirmasi listForResale (${pre.priceText}) di MetaMask…`);
      const tx = await listForResaleOnchain(pre.chainTokenId, pre.priceUnits);
      setOnchainStep('Memverifikasi transaksi di server…');
      await api.listPass(pass.tokenId, { wallet: walletAddress, priceIdr: price, onChainTxHash: tx.txHash });
      return `Tiket #${pass.tokenId} dipasang di Bursa Jual-Ulang Resmi seharga ${pre.priceText}.`;
    });
  };

  const handleOnchainUnlist = () => {
    if (!pass.chainTokenId) return;
    const chainTokenId = pass.chainTokenId;
    void runOnchain(async () => {
      setOnchainStep('Konfirmasi cancelResale di MetaMask…');
      const tx = await cancelResaleOnchain(chainTokenId);
      setOnchainStep('Memverifikasi transaksi di server…');
      await api.unlistPass(pass.tokenId, { wallet: walletAddress, onChainTxHash: tx.txHash });
      return `Jual-ulang tiket #${pass.tokenId} dibatalkan.`;
    });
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

      <div className="relative z-10 w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-3xl border border-[#E5DFD5] bg-white p-6 text-slate-800 shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-slate-100 pb-4">
          <div>
            <span className="text-[11px] font-bold tracking-wider text-[#D96549] uppercase">
              Pengalihan Nama Resmi
            </span>
            <h3 className="font-display text-xl font-bold text-[#1B382B] mt-0.5">
              Berhalangan hadir? Alihkan tanpa calo
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {destination.shortName} · {formatTicketCode(pass.tokenId)} · {pass.visitDate}
            </p>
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

        {isLocked ? (
          <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 p-5 text-center">
            <Lock className="mx-auto h-8 w-8 text-slate-500" />
            <h4 className="mt-2 font-bold text-sm text-slate-900">Tiket sudah pernah dialihkan</h4>
            <p className="mt-1 text-xs text-slate-600">
              Setiap tiket hanya boleh dialihkan nama {ANTI_CALO_RULES.maxTransfersPerTicket} kali. Aturan ini
              mencegah tiket berpindah tangan berulang kali di pasar gelap.
            </p>
          </div>
        ) : onchainPass ? (
          <div className="mt-4 space-y-4">
            <div className="grid grid-cols-2 gap-2 text-xs">
              {(['transfer', 'resale'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  disabled={submitting}
                  onClick={() => { sound.tap(); setOnchainMode(m); setError(null); }}
                  className={`rounded-xl border p-3 text-left cursor-pointer ${
                    onchainMode === m ? 'border-[#244436] bg-emerald-50 ring-1 ring-[#244436]' : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <span className="font-bold text-slate-900 flex items-center gap-1.5">
                    {m === 'transfer' ? <UserCheck className="h-3.5 w-3.5" /> : <Store className="h-3.5 w-3.5" />}
                    {m === 'transfer' ? 'Alihkan nama (gratis)' : 'Jual-ulang resmi'}
                  </span>
                  <span className="text-[11px] text-slate-500 block mt-0.5">
                    {m === 'transfer' ? 'transferName() · tanpa pembayaran' : 'listForResale() · dibeli lewat bursa, maks. harga asli'}
                  </span>
                </button>
              ))}
            </div>

            {onchainMode === 'transfer' ? (
              <div className="space-y-2">
                <input
                  type="text"
                  placeholder="Nama lengkap penerima sesuai KTP"
                  value={newName}
                  onChange={(e) => { setNewName(e.target.value); setError(null); }}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:bg-white focus:outline-none focus:border-emerald-700"
                />
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="NIK KTP penerima (16 digit)"
                  value={newNik}
                  onChange={(e) => { setNewNik(e.target.value.replace(/\D/g, '').slice(0, 16)); setError(null); }}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-mono text-slate-900 focus:bg-white focus:outline-none focus:border-emerald-700"
                />
                <input
                  type="text"
                  placeholder="Dompet penerima 0x… (opsional — kosongkan agar NFT tetap di dompet Anda)"
                  value={recipientWallet}
                  onChange={(e) => { setRecipientWallet(e.target.value.trim()); setError(null); }}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] font-mono text-slate-900 focus:bg-white focus:outline-none focus:border-emerald-700"
                />
                <p className="text-[11px] text-slate-500">
                  NIK hanya dikirim ke server; kontrak menerima komitmen identitas (hash), bukan NIK.
                </p>
              </div>
            ) : pass.listPriceOnchain ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                <span className="font-bold block">Sedang dijual di Bursa Jual-Ulang Resmi</span>
                <span className="block mt-0.5">
                  Harga: <strong className="font-mono">{pass.listPriceOnchain}</strong>
                  {pass.listPrice ? ` (≈ Rp ${pass.listPrice.toLocaleString('id-ID')})` : ''}. Pembeli membayar mUSDC langsung ke kontrak;
                  5% masuk dana konservasi.
                </span>
              </div>
            ) : (
              <div>
                <div className="flex items-baseline justify-between mb-1">
                  <label className="text-xs font-semibold text-slate-700">Harga jual-ulang</label>
                  <span className="text-[11px] text-slate-500">
                    Batas: <strong className="font-mono text-emerald-800">Rp {maxPrice.toLocaleString('id-ID')}</strong>
                  </span>
                </div>
                <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 focus-within:border-emerald-700">
                  <span className="text-xs text-slate-500">Rp</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={priceInput}
                    onChange={(e) => { setPriceInput(e.target.value.replace(/\D/g, '')); setPriceBlocked(false); setError(null); }}
                    className={`flex-1 bg-transparent text-sm font-mono font-bold focus:outline-none ${overCap ? 'text-rose-700' : 'text-slate-900'}`}
                  />
                </div>
                {overCap && (
                  <p className="mt-2 text-xs text-rose-700">Melebihi harga beli asli — kontrak akan menolak (Resale price exceeds original).</p>
                )}
                <p className="mt-2 text-[11px] text-slate-500">
                  Dikonversi ke mUSDC dengan kurs aplikasi. Pembeli mengisi nama & NIK-nya sendiri saat membeli.
                </p>
              </div>
            )}

            {error && (
              <div className="flex items-start gap-2 text-xs p-2.5 rounded-xl border bg-rose-50 border-rose-200 text-rose-800">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}
            {onchainStep && (
              <div className="flex items-center gap-2 text-xs text-slate-600">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>{onchainStep}</span>
              </div>
            )}

            <div className="flex items-center justify-between gap-2">
              <a
                href={polygonAmoyTxUrl(pass.txHash)}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[11px] text-emerald-800 hover:underline"
              >
                Token on-chain #{pass.chainTokenId}
              </a>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => { sound.tap(); onClose(); }}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={
                    onchainMode === 'transfer' ? handleOnchainTransfer : pass.listPriceOnchain ? handleOnchainUnlist : handleOnchainList
                  }
                  className="flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#244436] hover:bg-[#1A3328] text-white text-xs font-bold shadow-sm cursor-pointer disabled:opacity-60"
                >
                  {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>
                    {onchainMode === 'transfer'
                      ? 'Alihkan via MetaMask'
                      : pass.listPriceOnchain
                      ? 'Batalkan Jual-Ulang'
                      : 'Pasang di Bursa via MetaMask'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          <>
            {/* Current holder -> new holder */}
            <div className="mt-4 grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-xs">
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                <span className="text-[10px] uppercase font-bold text-slate-400 block">Pemegang saat ini</span>
                <span className="font-semibold text-slate-900 block truncate">{pass.holderName}</span>
                <span className="font-mono text-[10px] text-slate-500">{maskNik(pass.holderNik)}</span>
              </div>
              <ArrowRight className="h-4 w-4 text-slate-400" />
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3">
                <span className="text-[10px] uppercase font-bold text-emerald-700 block">Penerima baru</span>
                <span className="font-semibold text-slate-900 block truncate">{newName || '—'}</span>
                <span className="font-mono text-[10px] text-slate-500">{newNik.length === 16 ? maskNik(newNik) : 'NIK belum diisi'}</span>
              </div>
            </div>

            <div className="mt-4 space-y-2">
              <input
                type="text"
                placeholder="Nama lengkap penerima sesuai KTP"
                value={newName}
                onChange={(e) => { setNewName(e.target.value); setError(null); }}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:bg-white focus:outline-none focus:border-emerald-700"
              />
              <input
                type="text"
                inputMode="numeric"
                placeholder="NIK KTP penerima (16 digit)"
                value={newNik}
                onChange={(e) => { setNewNik(e.target.value.replace(/\D/g, '').slice(0, 16)); setError(null); }}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-mono text-slate-900 focus:bg-white focus:outline-none focus:border-emerald-700"
              />
            </div>

            {/* Price with hard cap at face value */}
            <div className="mt-4">
              <div className="flex items-baseline justify-between mb-1">
                <label className="text-xs font-semibold text-slate-700">Harga pengalihan (opsional)</label>
                <span className="text-[11px] text-slate-500">
                  Batas: <strong className="font-mono text-emerald-800">Rp {maxPrice.toLocaleString('id-ID')}</strong>
                </span>
              </div>
              <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 focus-within:border-emerald-700">
                <span className="text-xs text-slate-500">Rp</span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={priceInput}
                  onChange={(e) => { setPriceInput(e.target.value.replace(/\D/g, '')); setPriceBlocked(false); }}
                  className={`flex-1 bg-transparent text-sm font-mono font-bold focus:outline-none ${overCap ? 'text-rose-700' : 'text-slate-900'}`}
                />
              </div>
              {overCap && (
                <div className={`mt-2 flex items-start gap-2 text-xs p-2.5 rounded-xl border ${priceBlocked ? 'bg-rose-50 border-rose-300 text-rose-900' : 'bg-amber-50 border-amber-200 text-amber-900'}`}>
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>
                    {priceBlocked
                      ? `DITOLAK smart contract: harga Rp ${price.toLocaleString('id-ID')} melebihi harga beli asli. Mark-up adalah ciri praktik calo.`
                      : `Melebihi harga beli asli sebesar Rp ${(price - maxPrice).toLocaleString('id-ID')}. Transaksi akan ditolak.`}
                  </span>
                </div>
              )}
            </div>

            {error && (
              <div className="mt-3 flex items-start gap-2 text-xs p-2.5 rounded-xl border bg-rose-50 border-rose-200 text-rose-800">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div className="mt-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-900 space-y-1">
              <div className="flex items-center gap-1.5 font-bold">
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Yang terjadi setelah pengalihan</span>
              </div>
              <div>• Nama & NIK di tiket diganti ke penerima; QR lama langsung tidak berlaku.</div>
              <div>• Penerima wajib menunjukkan KTP atas nama baru di gerbang.</div>
              <div>• Tiket terkunci: tidak bisa dialihkan lagi (maks. {ANTI_CALO_RULES.maxTransfersPerTicket}x).</div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  sound.tap();
                  onClose();
                }}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleSubmit}
                disabled={submitting}
                className="flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#244436] hover:bg-[#1A3328] text-white text-xs font-bold shadow-sm cursor-pointer disabled:opacity-60"
              >
                <UserCheck className="w-3.5 h-3.5" />
                <span>{submitting ? 'Memproses…' : 'Alihkan Nama Tiket'}</span>
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
