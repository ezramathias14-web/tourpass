import React, { useRef, useState } from 'react';
import { SmartPass, Destination } from '../data/destinations';
import { ANTI_CALO_RULES, maskNik, formatTicketCode } from '../data/antiCalo';
import { validateTransferForm, maxTransferPrice } from '../data/formValidation';
import { X, Lock, AlertTriangle, UserCheck, ArrowRight, ShieldCheck } from 'lucide-react';
import { sound } from '../utils/sound';
import { api } from '../api/client';

interface Props {
  pass: SmartPass;
  destination: Destination;
  allPasses: SmartPass[];
  onClose: () => void;
  onConfirmTransfer: (pass: SmartPass, newHolder: { name: string; nik: string }, price: number) => Promise<void>;
  onRejected: () => void; // muat ulang statistik setelah penolakan dicatat
}

export const ResaleModal: React.FC<Props> = ({
  pass,
  destination,
  allPasses,
  onClose,
  onConfirmTransfer,
  onRejected
}) => {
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
