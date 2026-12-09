import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Store, Loader2, AlertTriangle, RefreshCw } from 'lucide-react';
import { Destination, SmartPass } from '../data/destinations';
import { formatTicketCode } from '../data/antiCalo';
import { api } from '../api/client';
import { sound } from '../utils/sound';
import { MOCK_USDC_SYMBOL, buyResaleOnchain } from '../utils/tourPassOnchain';

interface Props {
  destinations: Destination[];
  walletAddress: string;
  walletMode: 'demo' | 'metamask';
  refreshKey: number; // berubah setiap data aplikasi dimuat ulang
  onPurchased: (message: string) => void;
}

/**
 * Bursa Jual-Ulang Resmi (on-chain): tiket yang dipasang pemiliknya lewat listForResale.
 * Pembeli mengisi nama & NIK sendiri, membayar mUSDC lewat buyResale, dan kontrak memindahkan NFT.
 */
export const ResaleMarket: React.FC<Props> = ({ destinations, walletAddress, walletMode, refreshKey, onPurchased }) => {
  const [listings, setListings] = useState<SmartPass[]>([]);
  const [loading, setLoading] = useState(false);
  const [buying, setBuying] = useState<SmartPass | null>(null);
  const [name, setName] = useState('');
  const [nik, setNik] = useState('');
  const [step, setStep] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getResaleListings();
      setListings(res.listings);
    } catch {
      setListings([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  const handleBuy = async () => {
    if (!buying || inFlight.current) return;
    if (walletMode !== 'metamask') {
      setError('Hubungkan MetaMask untuk membeli tiket on-chain.');
      return;
    }
    inFlight.current = true;
    setError(null);
    try {
      setStep('Memeriksa NIK & aturan anti-calo di server…');
      const body = { wallet: walletAddress, name: name.trim(), nik: nik.trim() };
      const pre = await api.buyResalePass(buying.tokenId, { ...body, precheck: true });
      if (!pre.commitment || !pre.priceUnits || !pre.chainTokenId) throw new Error('Server tidak mengembalikan data pembelian.');
      const tx = await buyResaleOnchain({
        account: walletAddress,
        chainTokenId: pre.chainTokenId,
        priceUnits: pre.priceUnits,
        buyerIdentityCommitment: pre.commitment,
        onPhase: (phase) =>
          setStep(phase === 'approving' ? `Konfirmasi approve ${MOCK_USDC_SYMBOL} di MetaMask…` : 'Konfirmasi buyResale di MetaMask…')
      });
      setStep('Memverifikasi transaksi di server…');
      await api.buyResalePass(buying.tokenId, { ...body, onChainTxHash: tx.txHash });
      sound.mint();
      const label = formatTicketCode(buying.tokenId);
      setBuying(null);
      setName('');
      setNik('');
      onPurchased(`Tiket ${label} kini milik Anda atas nama ${body.name} (buyResale ${tx.txHash.slice(0, 10)}…).`);
    } catch (err) {
      sound.error();
      setError(err instanceof Error && err.message ? err.message : 'Pembelian gagal.');
    } finally {
      inFlight.current = false;
      setStep(null);
    }
  };

  return (
    <div className="rounded-2xl bg-white border border-[#E5DFD5] p-5 shadow-xs">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Store className="h-4 w-4 text-[#244436]" />
          <h3 className="font-bold text-sm text-[#1B382B]">Bursa Jual-Ulang Resmi (On-Chain)</h3>
        </div>
        <button
          type="button"
          onClick={() => { sound.tap(); void load(); }}
          className="flex items-center gap-1 text-[11px] font-semibold text-emerald-800 hover:text-emerald-900 cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Muat ulang</span>
        </button>
      </div>
      <p className="mt-1 text-[11px] text-slate-500">
        Harga maksimal = harga beli asli (ditegakkan smart contract). Pembayaran {MOCK_USDC_SYMBOL} langsung ke kontrak; 5% untuk dana
        konservasi. Setiap tiket hanya bisa berpindah tangan sekali.
      </p>

      {listings.length === 0 ? (
        <div className="mt-3 rounded-xl border border-dashed border-slate-300 p-4 text-center text-xs text-slate-500">
          {loading ? 'Memuat bursa…' : 'Belum ada tiket yang dijual-ulang.'}
        </div>
      ) : (
        <div className="mt-3 space-y-2">
          {listings.map((l) => {
            const dest = destinations.find((d) => d.id === l.destId);
            const mine = l.ownerWallet.toLowerCase() === walletAddress.toLowerCase();
            const selected = buying?.tokenId === l.tokenId;
            return (
              <div key={l.tokenId} className={`rounded-xl border p-3 text-xs ${selected ? 'border-[#244436] bg-emerald-50/40' : 'border-slate-200'}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="font-bold text-slate-900 block truncate">{dest?.shortName ?? l.destId}</span>
                    <span className="text-slate-500 block">
                      {l.visitDate} · {l.slotTime} · {formatTicketCode(l.tokenId)} · on-chain #{l.chainTokenId}
                    </span>
                    <span className="text-slate-400 block">Penjual: {l.holderName}</span>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="font-mono font-bold text-[#244436] block">{l.listPriceOnchain}</span>
                    {l.listPrice ? <span className="text-[10px] text-slate-500">≈ Rp {l.listPrice.toLocaleString('id-ID')}</span> : null}
                  </div>
                </div>
                {mine ? (
                  <span className="mt-2 block text-[11px] text-slate-500">Tiket Anda — batalkan lewat menu Alihkan di tiket.</span>
                ) : selected ? (
                  <div className="mt-3 space-y-2">
                    <input
                      type="text"
                      placeholder="Nama lengkap Anda sesuai KTP"
                      value={name}
                      onChange={(e) => { setName(e.target.value); setError(null); }}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs focus:outline-none focus:border-emerald-700"
                    />
                    <input
                      type="text"
                      inputMode="numeric"
                      placeholder="NIK KTP Anda (16 digit)"
                      value={nik}
                      onChange={(e) => { setNik(e.target.value.replace(/\D/g, '').slice(0, 16)); setError(null); }}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-mono focus:outline-none focus:border-emerald-700"
                    />
                    {error && (
                      <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-2 text-rose-800">
                        <AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                        <span>{error}</span>
                      </div>
                    )}
                    {step && (
                      <div className="flex items-center gap-2 text-slate-600">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>{step}</span>
                      </div>
                    )}
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        disabled={Boolean(step)}
                        onClick={() => { sound.tap(); setBuying(null); setError(null); }}
                        className="px-3 py-1.5 font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                      >
                        Batal
                      </button>
                      <button
                        type="button"
                        disabled={Boolean(step) || name.trim().length < 3 || nik.length !== 16}
                        onClick={handleBuy}
                        className="rounded-lg bg-[#244436] hover:bg-[#1A3328] px-3 py-1.5 font-bold text-white cursor-pointer disabled:opacity-50"
                      >
                        Beli {l.listPriceOnchain} via MetaMask
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => { sound.tap(); setBuying(l); setError(null); }}
                    className="mt-2 rounded-lg border border-[#244436]/40 px-3 py-1.5 font-bold text-[#244436] hover:bg-emerald-50 cursor-pointer"
                  >
                    Beli tiket ini
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
