import React, { useState, useEffect, useRef } from 'react';
import { Destination, SmartPass } from '../data/destinations';
import { ANTI_CALO_RULES, checkOrderGuests } from '../data/antiCalo';
import { validateCheckoutForm } from '../data/formValidation';
import { SMART_CONTRACT } from '../data/blockchain';
import {
  STABLECOINS,
  StableBalances,
  StablecoinSymbol,
  formatToken,
  getStablecoin,
  idrToToken
} from '../data/stablecoins';
import { QR } from '../utils/qr';
import { X, Check, Copy, AlertCircle, ArrowRight, Clock, Ticket, ShieldCheck, Fingerprint, Bot, Wallet, Loader2 } from 'lucide-react';
import { sound } from '../utils/sound';
import { api, ApiError } from '../api/client';
import { POLYGON_AMOY, Web3ActionError, authorizeCheckoutWithWallet } from '../utils/web3';
import {
  MOCK_USDC_SYMBOL,
  ONCHAIN_ENABLED,
  OnchainQuote,
  buildPassMetadataURI,
  getOnchainQuote,
  mintTourPassOrder
} from '../utils/tourPassOnchain';

interface Props {
  destination: Destination | null;
  slotTime: string;
  visitDate: string;
  guestCount: number;
  userName: string;
  userEmail: string;
  existingPasses: SmartPass[];
  walletAddress: string;
  walletMode?: 'demo' | 'metamask';
  stableBalances: StableBalances;
  onTopUp: () => void;
  onClose: () => void;
  onDataChanged: () => void; // statistik penolakan berubah di server
  onSuccess: (result: { tokenIds: number[] }) => void;
}

export const CheckoutModal: React.FC<Props> = ({
  destination,
  slotTime,
  visitDate,
  guestCount,
  userName,
  userEmail,
  existingPasses,
  walletAddress,
  walletMode = 'demo',
  stableBalances,
  onTopUp,
  onClose,
  onDataChanged,
  onSuccess
}) => {
  if (!destination) return null;

  // Batas tiket per transaksi: jumlah tamu dari pencarian dipotong sesuai aturan anti-calo
  const ticketCount = Math.min(guestCount, ANTI_CALO_RULES.maxTicketsPerOrder);
  const wasCapped = guestCount > ticketCount;

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [buyerName, setBuyerName] = useState(userName);
  const [buyerEmail, setBuyerEmail] = useState(userEmail);
  const [buyerPhone, setBuyerPhone] = useState('081234567890');
  const [promoCode, setPromoCode] = useState('');
  const [promoDiscount, setPromoDiscount] = useState(0);

  // Visitors list with NIK
  const [guests, setGuests] = useState(
    Array.from({ length: ticketCount }, (_, i) => ({
      name: i === 0 ? userName : '',
      nik: i === 0 ? '3308121205950001' : ''
    }))
  );

  const [agreed, setAgreed] = useState(false);
  const [payCoin, setPayCoin] = useState<StablecoinSymbol>('IDRX');
  const [orderId, setOrderId] = useState('');
  const [txHashResult, setTxHashResult] = useState('');
  const [secondsRemaining, setSecondsRemaining] = useState(900); // 15 minutes
  const [copied, setCopied] = useState(false);
  // Pembayaran stablecoin = 2 transaksi: approve() token lalu mintPass() yang menarik token
  const [payPhase, setPayPhase] = useState<'idle' | 'approving' | 'minting'>('idle');
  const [payError, setPayError] = useState<string | null>(null);
  const [payErrorCode, setPayErrorCode] = useState<string | null>(null);
  const [retryingConnection, setRetryingConnection] = useState(false);
  const [isOnChainResult, setIsOnChainResult] = useState(false);
  // Mode on-chain: MetaMask + VITE_TOURPASS_MODE=onchain → bayar mUSDC & mint ERC-721 sungguhan di Polygon Amoy
  const useOnchain = walletMode === 'metamask' && ONCHAIN_ENABLED;
  const [onchainQuote, setOnchainQuote] = useState<OnchainQuote | null>(null);
  const [onchainQuoteError, setOnchainQuoteError] = useState<string | null>(null);
  const [chainTokenIds, setChainTokenIds] = useState<number[]>([]);

  // Kunci sinkron untuk mencegah klik beruntun / skrip ganda (T-10)
  const payInFlightRef = useRef(false);
  const orderCompletedRef = useRef(false);
  const idempotencyKeyRef = useRef(
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `ord-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
  );

  // Anti-calo: validasi identitas & verifikasi manusia
  const [guestErrors, setGuestErrors] = useState<(string | null)[]>([]);
  const [humanVerified, setHumanVerified] = useState(false);
  const [holdProgress, setHoldProgress] = useState(0);
  const [botWarning, setBotWarning] = useState<string | null>(null);
  const holdTimer = useRef<number | null>(null);
  // Verifikasi manusia di frontend: kapan form dibuka & berapa lama tombol ditahan
  const openedAt = useRef(Date.now());
  const [holdMs, setHoldMs] = useState(0);
  const [mintedTokenIds, setMintedTokenIds] = useState<number[]>([]);

  const payQrCanvasRef = useRef<HTMLCanvasElement>(null);

  const basePricePerPerson = destination.basePrice;
  const subtotal = basePricePerPerson * ticketCount;
  const serviceFee = 5000;
  const discountAmount = Math.round(subtotal * promoDiscount);
  const totalAmount = subtotal + serviceFee - discountAmount;

  const coin = getStablecoin(payCoin);
  const tokenAmount = idrToToken(totalAmount, coin);
  const coinBalance = stableBalances[payCoin];
  const insufficient = useOnchain
    ? Boolean(onchainQuote && onchainQuote.balance < onchainQuote.total)
    : coinBalance < tokenAmount;
  const payAmountText = useOnchain ? onchainQuote?.totalText ?? `… ${MOCK_USDC_SYMBOL}` : formatToken(tokenAmount, payCoin);
  const payBalanceText = useOnchain ? onchainQuote?.balanceText ?? '…' : formatToken(coinBalance, payCoin);

  // Mode on-chain: baca harga slot & saldo mUSDC langsung dari kontrak saat masuk langkah bayar
  useEffect(() => {
    if (!useOnchain || step !== 3) return;
    let cancelled = false;
    setOnchainQuoteError(null);
    getOnchainQuote({ account: walletAddress, destinationId: destination.id, visitDate, slotTime, ticketCount })
      .then((q) => { if (!cancelled) setOnchainQuote(q); })
      .catch((err) => { if (!cancelled) setOnchainQuoteError(err instanceof Error ? err.message : 'Gagal membaca kontrak.'); });
    return () => { cancelled = true; };
  }, [useOnchain, step, walletAddress, destination.id, visitDate, slotTime, ticketCount]);

  // Sync guests array with ticketCount prop
  useEffect(() => {
    setGuests(
      Array.from({ length: ticketCount }, (_, i) => ({
        name: i === 0 ? userName : '',
        nik: i === 0 ? '3308121205950001' : ''
      }))
    );
  }, [ticketCount, userName]);

  // QR pembayaran EIP-681: dipindai dompet ponsel untuk transfer token ke kontrak TourPass
  const paymentUri = `ethereum:${coin.address}@80002/transfer?address=${SMART_CONTRACT.address}&uint256=${Math.round(tokenAmount * 10 ** coin.decimals)}`;
  useEffect(() => {
    if (step === 3 && payQrCanvasRef.current) {
      QR.renderToCanvas(payQrCanvasRef.current, paymentUri, 170);
    }
  }, [step, paymentUri]);

  // Invoice countdown
  useEffect(() => {
    if (step !== 3) return;
    const timer = setInterval(() => {
      setSecondsRemaining((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [step]);

  const stopHold = () => {
    if (holdTimer.current) window.clearInterval(holdTimer.current);
    holdTimer.current = null;
    setHoldProgress((prev) => (prev >= 1 ? 1 : 0));
  };

  // Verifikasi manusia hanya bisa dilakukan setelah nama & NIK semua pengunjung valid
  const liveGuestErrors = checkOrderGuests(guests, existingPasses, destination.id, visitDate);
  const identityComplete = liveGuestErrors.every((e) => !e);

  const resetVerification = () => {
    stopHold();
    setHumanVerified(false);
    setHoldProgress(0);
    setHoldMs(0);
  };

  const startHold = () => {
    if (humanVerified || holdTimer.current) return;
    if (!identityComplete) {
      sound.warning();
      setGuestErrors(liveGuestErrors);
      const firstIdx = liveGuestErrors.findIndex(Boolean);
      const firstMsg = firstIdx >= 0 ? `Pengunjung #${firstIdx + 1}: ${liveGuestErrors[firstIdx]}` : 'Lengkapi nama & NIK KTP yang valid untuk semua pengunjung sebelum verifikasi.';
      setBotWarning(firstMsg);
      return;
    }
    const startedAt = Date.now();
    holdTimer.current = window.setInterval(() => {
      const progress = Math.min(1, (Date.now() - startedAt) / ANTI_CALO_RULES.humanHoldMs);
      setHoldProgress(progress);
      if (progress >= 1) {
        stopHold();
        setHoldMs(Date.now() - startedAt);
        setHumanVerified(true);
        setBotWarning(null);
        sound.success();
      }
    }, 30);
  };

  useEffect(() => () => stopHold(), []);

  /** Semua validasi form checkout dijalankan di frontend (src/data/formValidation.ts). */
  const handleContinueToPayment = () => {
    const result = validateCheckoutForm({
      guests,
      existingPasses,
      destId: destination.id,
      visitDate,
      humanVerified,
      holdMs,
      formSeconds: (Date.now() - openedAt.current) / 1000
    });
    setGuestErrors(result.guestErrors ?? []);
    if (!result.ok) {
      sound.error();
      setBotWarning(result.guestErrors ? null : result.message ?? null);
      if (result.code === 'TOO_FAST') {
        resetVerification();
        openedAt.current = Date.now() - ANTI_CALO_RULES.minFormSeconds * 1000;
      }
      // Penolakan dicatat ke statistik Pusat Anti-Calo (data disimpan server)
      if (result.kind && result.code !== 'NOT_VERIFIED') {
        api.recordRejection(result.kind, result.count).then(onDataChanged).catch(() => undefined);
      }
      return;
    }
    sound.tap();
    setStep(2);
  };

  const handleApplyPromo = () => {
    sound.tap();
    if (promoCode.trim().toUpperCase() === 'TOURPASS10') {
      setPromoDiscount(0.1);
      sound.success();
    } else {
      setPromoDiscount(0);
    }
  };

  const handleCopyAddress = () => {
    navigator.clipboard.writeText(SMART_CONTRACT.address);
    setCopied(true);
    sound.tap();
    setTimeout(() => setCopied(false), 2000);
  };

  const handlePayStablecoin = async () => {
    if (payInFlightRef.current || orderCompletedRef.current || payPhase !== 'idle') return;
    if (!useOnchain && insufficient) {
      sound.error();
      setPayErrorCode('INSUFFICIENT_BALANCE');
      setPayError(`Saldo ${payCoin} tidak cukup. Butuh ${formatToken(tokenAmount, payCoin)}, saldo ${formatToken(coinBalance, payCoin)}.`);
      return;
    }

    payInFlightRef.current = true;
    setPayError(null);
    setPayErrorCode(null);
    sound.tap();
    setPayPhase('approving');

    let mintedOnchainHash: string | undefined;
    try {
      let onChainTxHash: string | undefined;
      let onChainBlockNumber: number | undefined;
      let onChainTokenIds: number[] | undefined;

      if (useOnchain) {
        // 1) Komitmen identitas dari server (NIK tidak pernah dikirim ke blockchain)
        const { commitments } = await api.getIdentityCommitments(walletAddress, guests.map((g) => g.nik.trim()));
        // 2) approve mUSDC → 3) mintPasses, tunggu receipt sukses
        const mint = await mintTourPassOrder({
          account: walletAddress,
          destinationId: destination.id,
          visitDate,
          slotTime,
          identityCommitments: commitments,
          metadataURIs: guests.map((_, i) =>
            buildPassMetadataURI({ destinationId: destination.id, destinationName: destination.shortName, visitDate, slotTime, index: i })
          ),
          onPhase: setPayPhase
        });
        mintedOnchainHash = mint.txHash;
        onChainTxHash = mint.txHash;
        onChainBlockNumber = mint.blockNumber;
        onChainTokenIds = mint.chainTokenIds;
        setChainTokenIds(mint.chainTokenIds);
      } else if (walletMode === 'metamask') {
        const auth = await authorizeCheckoutWithWallet({
          account: walletAddress,
          destId: destination.id,
          destName: destination.shortName,
          visitDate,
          ticketCount,
          payCoin,
          tokenAmountText: formatToken(tokenAmount, payCoin),
          totalIdr: totalAmount
        });
        if (auth.isOnChain && auth.txHash) {
          onChainTxHash = auth.txHash;
          onChainBlockNumber = auth.blockNumber;
        }
      } else {
        await new Promise((r) => setTimeout(r, 450)); // jeda visual simulasi approve()
      }

      setPayPhase('minting');
      const result = await api.createOrder({
        wallet: walletAddress,
        destId: destination.id,
        visitDate,
        slotTime,
        paySymbol: payCoin,
        guests,
        idempotencyKey: idempotencyKeyRef.current,
        onChainTxHash,
        onChainBlockNumber,
        onChainTokenIds
      });
      orderCompletedRef.current = true;
      setOrderId(result.orderId);
      setTxHashResult(result.isOnChain && onChainTxHash ? onChainTxHash : result.txHash);
      setIsOnChainResult(Boolean(result.isOnChain));
      setMintedTokenIds(result.tokenIds);
      setStep(4);
      sound.success();
    } catch (err) {
      sound.error();
      if (err instanceof Web3ActionError) {
        setPayErrorCode(err.code);
        setPayError(err.message);
      } else if (err instanceof ApiError && mintedOnchainHash) {
        // Tiket sudah tercetak di blockchain; hanya pencatatan server yang gagal
        setPayErrorCode(err.code);
        setPayError(
          `Tiket sudah tercetak on-chain (tx ${mintedOnchainHash.slice(0, 10)}…${mintedOnchainHash.slice(-6)}), tetapi gagal dicatat di server TourPass: ${err.message}`
        );
      } else if (err instanceof ApiError) {
        const isNetwork = err.code === 'SERVER_UNREACHABLE' || err.status === 0 || err.status >= 502;
        setPayErrorCode(isNetwork ? 'SERVER_UNREACHABLE' : err.code);
        setPayError(
          isNetwork
            ? 'Tidak dapat terhubung ke server TourPass. Pastikan server backend berjalan lalu klik Cek Koneksi.'
            : err.message
        );
      } else {
        setPayErrorCode('SERVER_UNREACHABLE');
        setPayError('Tidak dapat terhubung ke server TourPass. Pastikan server backend berjalan lalu klik Cek Koneksi.');
      }
    } finally {
      payInFlightRef.current = false;
      setPayPhase('idle');
      onDataChanged();
    }
  };

  const handleCheckServerConnection = async () => {
    sound.tap();
    setRetryingConnection(true);
    try {
      await api.checkHealth();
      setPayError(null);
      setPayErrorCode(null);
      onDataChanged();
      sound.success();
    } catch {
      sound.error();
      setPayErrorCode('SERVER_UNREACHABLE');
      setPayError('Server backend masih belum merespons. Pastikan layanan aktif (npm run dev) lalu coba lagi.');
    } finally {
      setRetryingConnection(false);
    }
  };

  const handleComplete = () => {
    onSuccess({ tokenIds: mintedTokenIds });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
      <div
        className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs"
        onClick={() => {
          if (step < 3) {
            sound.tap();
            onClose();
          }
        }}
      />

      <div className="relative z-10 w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-3xl border border-[#E5DFD5] bg-white p-5 sm:p-7 text-slate-800 shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-slate-100 pb-4">
          <div>
            <span className="text-[11px] font-bold tracking-wider text-[#D96549] uppercase">
              LANGKAH {step} DARI 4
            </span>
            <h3 className="font-display text-xl font-bold text-[#1B382B] mt-0.5">
              {step === 1 && 'Data Identitas Pengunjung'}
              {step === 2 && 'Pilih Stablecoin Pembayaran'}
              {step === 3 && 'Bayar dengan Stablecoin'}
              {step === 4 && 'Tiket Berhasil Diterbitkan'}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {destination.shortName} · {visitDate} · {slotTime} {destination.timezone} · {ticketCount} Tiket
            </p>
          </div>
          {step !== 3 && step !== 4 && (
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
          )}
        </div>

        {/* Step 1: Buyer and Guest Identities */}
        {step === 1 && (
          <div className="mt-5 space-y-4">
            <div className="rounded-2xl border border-[#244436]/25 bg-emerald-50/60 p-3.5 text-[11px] text-emerald-950 space-y-1.5">
              <div className="flex items-center gap-1.5 font-bold text-xs text-[#1B382B]">
                <ShieldCheck className="h-4 w-4 text-emerald-700" />
                <span>Tiket ini dilindungi sistem anti-calo</span>
              </div>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-emerald-900">
                <li>• Maks. {ANTI_CALO_RULES.maxTicketsPerOrder} tiket per transaksi</li>
                <li>• 1 NIK = 1 tiket per destinasi & tanggal</li>
                <li>• Nama & NIK tercetak permanen di tiket</li>
                <li>• Dicocokkan dengan KTP fisik di gerbang</li>
              </ul>
              {wasCapped && (
                <div className="flex items-start gap-1.5 rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-1.5 text-amber-900">
                  <AlertCircle className="h-3.5 w-3.5 mt-0.5 shrink-0 text-amber-600" />
                  <span>Anda memilih {guestCount} tiket. Satu pesanan dibatasi {ticketCount} tiket; sisanya dipesan dengan akun & NIK masing-masing.</span>
                </div>
              )}
            </div>

            <div className="space-y-3">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400 block">
                Kontak Pemesan
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                    Nama Pemesan
                  </label>
                  <input
                    type="text"
                    value={buyerName}
                    onChange={(e) => setBuyerName(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:bg-white focus:outline-none focus:border-emerald-700"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                    No. WhatsApp (Aktif)
                  </label>
                  <input
                    type="tel"
                    value={buyerPhone}
                    onChange={(e) => setBuyerPhone(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:bg-white focus:outline-none focus:border-emerald-700"
                  />
                </div>
              </div>
            </div>

            {/* Guests Details */}
            <div className="space-y-3 pt-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400 block">
                Identitas Pengunjung ({guests.length} Orang)
              </span>
              <div className="space-y-2">
                {guests.map((g, idx) => (
                  <div key={idx} className={`p-3 rounded-xl border space-y-2 ${guestErrors[idx] ? 'border-rose-300 bg-rose-50/60' : 'border-slate-200 bg-slate-50'}`}>
                    <span className="text-xs font-bold text-slate-700 block">
                      Pengunjung #{idx + 1}
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        placeholder="Nama Lengkap KTP/Paspor"
                        value={g.name}
                        onChange={(e) => {
                          const updated = [...guests];
                          updated[idx].name = e.target.value;
                          setGuests(updated);
                          resetVerification();
                          setGuestErrors((prev) => prev.map((err, i) => (i === idx ? null : err)));
                        }}
                        className={`rounded-lg border bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none ${
                          guestErrors[idx] && /nama/i.test(guestErrors[idx]!)
                            ? 'border-rose-400 focus:border-rose-600'
                            : 'border-slate-200 focus:border-emerald-700'
                        }`}
                      />
                      <input
                        type="text"
                        placeholder="NIK KTP (16 Digit)"
                        value={g.nik}
                        onChange={(e) => {
                          const updated = [...guests];
                          updated[idx].nik = e.target.value.replace(/\D/g, '').slice(0, 16);
                          setGuests(updated);
                          resetVerification();
                          setGuestErrors((prev) => prev.map((err, i) => (i === idx ? null : err)));
                        }}
                        inputMode="numeric"
                        className={`rounded-lg border bg-white px-2.5 py-1.5 text-xs text-slate-900 font-mono focus:outline-none ${
                          guestErrors[idx] && !/nama/i.test(guestErrors[idx]!)
                            ? 'border-rose-400 focus:border-rose-600'
                            : 'border-slate-200 focus:border-emerald-700'
                        }`}
                      />
                    </div>
                    {guestErrors[idx] && (
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-rose-700">
                        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                        <span>{guestErrors[idx]}</span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Human verification (anti-bot) */}
            <div className="space-y-2 pt-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400 block">
                Verifikasi Bukan Bot
              </span>
              <button
                type="button"
                onPointerDown={startHold}
                onPointerUp={stopHold}
                onPointerLeave={stopHold}
                onKeyDown={(e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) startHold(); }}
                onKeyUp={stopHold}
                aria-disabled={!identityComplete}
                className={`relative w-full overflow-hidden rounded-xl border px-4 py-3 text-xs font-bold select-none touch-none transition-colors ${
                  humanVerified
                    ? 'border-emerald-400 bg-emerald-50 text-emerald-900 cursor-default'
                    : identityComplete
                    ? 'border-slate-300 bg-white text-slate-700 hover:border-[#244436] cursor-pointer'
                    : 'border-dashed border-slate-300 bg-slate-50 text-slate-400 cursor-not-allowed'
                }`}
              >
                {!humanVerified && (
                  <span
                    className="absolute inset-y-0 left-0 bg-emerald-100"
                    style={{ width: `${holdProgress * 100}%` }}
                  />
                )}
                <span className="relative flex items-center justify-center gap-2">
                  {humanVerified ? <Check className="h-4 w-4 text-emerald-700" /> : <Fingerprint className="h-4 w-4 text-[#244436]" />}
                  <span>
                    {humanVerified
                      ? 'Terverifikasi sebagai manusia'
                      : identityComplete
                      ? 'Tekan & tahan untuk verifikasi manusia'
                      : 'Isi nama & NIK KTP semua pengunjung dulu'}
                  </span>
                </span>
              </button>
              {botWarning && (
                <div className="flex items-start gap-1.5 rounded-lg bg-rose-50 border border-rose-200 px-2.5 py-1.5 text-[11px] text-rose-800">
                  <Bot className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                  <span>{botWarning}</span>
                </div>
              )}
            </div>

            {/* Action */}
            <div className="pt-3 border-t border-slate-100 flex justify-end">
              <button
                type="button"
                onClick={handleContinueToPayment}
                className="flex items-center gap-1.5 rounded-xl bg-[#244436] hover:bg-[#1A3328] text-white px-5 py-2.5 text-xs font-bold shadow-sm transition-all cursor-pointer disabled:opacity-60"
              >
                <span>Lanjut ke Pembayaran</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* Step 2: Stablecoin Selection */}
        {step === 2 && (
          <div className="mt-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400 block">
                Bayar dengan Stablecoin (Polygon Amoy)
              </span>
              <span className="font-mono text-[10px] text-slate-500">
                {walletAddress.slice(0, 6)}…{walletAddress.slice(-4)}
              </span>
            </div>

            <div className="space-y-2">
              {STABLECOINS.map((c) => {
                const amount = idrToToken(totalAmount, c);
                const balance = stableBalances[c.symbol];
                const enough = balance >= amount;
                const selected = payCoin === c.symbol;
                return (
                  <label
                    key={c.symbol}
                    onClick={() => { sound.tap(); setPayCoin(c.symbol); setPayError(null); setPayErrorCode(null); }}
                    className={`flex items-center justify-between gap-3 p-3.5 rounded-2xl border cursor-pointer transition-all ${
                      selected
                        ? 'border-[#244436] bg-emerald-50/50 shadow-xs ring-1 ring-[#244436]'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={`h-9 w-12 shrink-0 rounded text-white font-black text-[10px] flex items-center justify-center ${c.badgeClass}`}>
                        {c.symbol}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-xs text-slate-900">{c.name}</span>
                          {c.symbol === 'IDRX' && (
                            <span className="rounded-full bg-emerald-100 text-emerald-800 text-[9px] font-bold px-1.5">
                              Rupiah · tanpa konversi
                            </span>
                          )}
                        </div>
                        <span className={`text-[11px] block ${enough ? 'text-slate-500' : 'text-rose-600 font-semibold'}`}>
                          {c.peg} · Saldo {formatToken(balance, c.symbol)}{!enough && ' (kurang)'}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono text-xs font-bold text-slate-900">{formatToken(amount, c.symbol)}</span>
                      <input type="radio" checked={selected} readOnly className="text-emerald-700" />
                    </div>
                  </label>
                );
              })}
            </div>

            {/* Price Breakdown */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs space-y-1.5">
              <div className="flex justify-between text-slate-600">
                <span>Tiket ({ticketCount}x Rp {basePricePerPerson.toLocaleString('id-ID')})</span>
                <span className="font-mono">Rp {subtotal.toLocaleString('id-ID')}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Asuransi Wisata Jasa Raharja & Konservasi</span>
                <span className="font-mono">Rp {serviceFee.toLocaleString('id-ID')}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Biaya gas jaringan</span>
                <span className="font-mono text-emerald-700">Gratis (Paymaster Balai)</span>
              </div>
              <div className="flex justify-between font-bold text-slate-900 border-t border-slate-200 pt-2 text-sm">
                <span>Total Pembayaran</span>
                <span className="text-right">
                  <span className="font-mono text-[#244436] block">{formatToken(tokenAmount, payCoin)}</span>
                  {payCoin !== 'IDRX' && (
                    <span className="font-mono text-[10px] font-normal text-slate-500 block">
                      ≈ Rp {totalAmount.toLocaleString('id-ID')} · kurs Rp {coin.idrPerToken.toLocaleString('id-ID')}/{payCoin}
                    </span>
                  )}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="text-xs font-semibold text-slate-600 hover:text-slate-900"
              >
                ← Kembali
              </button>

              <button
                type="button"
                onClick={() => {
                  sound.tap();
                  setStep(3);
                }}
                className="flex items-center gap-1.5 rounded-xl bg-[#244436] hover:bg-[#1A3328] text-white px-5 py-2.5 text-xs font-bold shadow-sm cursor-pointer"
              >
                <span>Lanjut Bayar {payCoin}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* Step 3: Stablecoin Payment */}
        {step === 3 && (
          <div className="mt-5 space-y-4">
            <div className="flex justify-center">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 border border-slate-200 px-3.5 py-1 text-xs font-mono text-slate-700 font-semibold">
                <Clock className="h-3.5 w-3.5 text-[#D96549]" />
                <span>
                  Kuota ditahan: {Math.floor(secondsRemaining / 60)}m {secondsRemaining % 60}s
                </span>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-center">
              <span className="text-[11px] uppercase font-bold text-slate-400 block">Jumlah yang dibayar</span>
              <span className="font-mono text-2xl font-black text-[#1B382B] block mt-0.5">{payAmountText}</span>
              <span className="text-[11px] text-slate-500">
                {useOnchain
                  ? `Harga resmi dari smart contract · ${MOCK_USDC_SYMBOL} (token uji, tanpa nilai uang) di Polygon Amoy`
                  : `Rp ${totalAmount.toLocaleString('id-ID')} · ${coin.name} di Polygon Amoy`}
              </span>
              {useOnchain && onchainQuoteError && (
                <span className="mt-1 block text-[11px] font-semibold text-rose-600">{onchainQuoteError}</span>
              )}
              {useOnchain && onchainQuote && !onchainQuote.active && (
                <span className="mt-1 block text-[11px] font-semibold text-rose-600">
                  Sesi ini belum dibuka di smart contract. Admin perlu menjalankan skrip configure-slots.
                </span>
              )}
            </div>

            {/* Option A: connected wallet */}
            <div className="rounded-2xl border border-[#244436]/30 bg-white p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs font-bold text-[#1B382B]">
                  <Wallet className="h-4 w-4" />
                  {useOnchain
                    ? 'MetaMask · Mint On-Chain (Polygon Amoy)'
                    : walletMode === 'metamask'
                    ? 'MetaMask Terhubung (Polygon Amoy)'
                    : 'Dompet Demo (Simulasi Lokal)'}
                </span>
                <span className="font-mono text-[11px] text-slate-500">
                  Saldo: <strong className={insufficient ? 'text-rose-600' : 'text-slate-900'}>{payBalanceText}</strong>
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div className={`rounded-xl border p-2.5 ${payPhase === 'minting' || step > 3 ? 'border-emerald-300 bg-emerald-50' : payPhase === 'approving' ? 'border-amber-300 bg-amber-50' : 'border-slate-200 bg-slate-50'}`}>
                  <span className="font-bold block text-slate-900">
                    1. {useOnchain ? `approve() ${MOCK_USDC_SYMBOL}` : walletMode === 'metamask' ? 'Otorisasi Wallet' : 'approve()'}
                  </span>
                  <span className="text-slate-500">Izinkan penarikan {payAmountText}</span>
                </div>
                <div className={`rounded-xl border p-2.5 ${payPhase === 'minting' ? 'border-amber-300 bg-amber-50' : 'border-slate-200 bg-slate-50'}`}>
                  <span className="font-bold block text-slate-900">2. {useOnchain ? 'mintPasses()' : 'mintPass()'}</span>
                  <span className="text-slate-500">Token ditarik & {ticketCount} tiket dicetak</span>
                </div>
              </div>

              {payError && (
                <div className="flex items-start justify-between gap-2 rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-[11px] text-rose-800">
                  <span className="flex items-start gap-1.5">
                    <AlertCircle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                    <span>{payError}</span>
                  </span>
                  {payErrorCode === 'INSUFFICIENT_BALANCE' && (
                    <button
                      type="button"
                      onClick={() => { sound.tap(); onTopUp(); setPayError(null); setPayErrorCode(null); }}
                      className="shrink-0 rounded-lg bg-white border border-rose-300 px-2 py-1 font-bold text-rose-800 hover:bg-rose-100 cursor-pointer"
                    >
                      Isi saldo uji
                    </button>
                  )}
                  {payErrorCode === 'SERVER_UNREACHABLE' && (
                    <button
                      type="button"
                      onClick={handleCheckServerConnection}
                      disabled={retryingConnection}
                      className="shrink-0 rounded-lg bg-white border border-rose-300 px-2.5 py-1 font-bold text-rose-800 hover:bg-rose-100 cursor-pointer disabled:opacity-60"
                    >
                      {retryingConnection ? 'Memeriksa…' : 'Cek Koneksi'}
                    </button>
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={handlePayStablecoin}
                disabled={payPhase !== 'idle' || (useOnchain && (!onchainQuote || !onchainQuote.active))}
                className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#244436] hover:bg-[#1A3328] py-3 text-xs font-bold text-white shadow-sm cursor-pointer disabled:opacity-60"
              >
                {payPhase !== 'idle' && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>
                  {payPhase === 'approving'
                    ? walletMode === 'metamask'
                      ? 'Menunggu konfirmasi di MetaMask…'
                      : `Menunggu approve ${payCoin}…`
                    : payPhase === 'minting'
                    ? useOnchain
                      ? 'Konfirmasi mintPasses di MetaMask & menunggu blok…'
                      : 'Menarik token & mencetak tiket…'
                    : useOnchain
                    ? `Bayar ${payAmountText} & Mint NFT via MetaMask`
                    : walletMode === 'metamask'
                    ? `Bayar ${formatToken(tokenAmount, payCoin)} via MetaMask`
                    : `Bayar ${formatToken(tokenAmount, payCoin)} (Simulasi)`}
                </span>
              </button>
            </div>

            {/* Option B: scan from mobile wallet */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 flex flex-col sm:flex-row items-center gap-4">
              <canvas ref={payQrCanvasRef} className="block rounded-lg border border-slate-200 shrink-0" />
              <div className="text-xs text-slate-600 space-y-2 min-w-0">
                <span className="font-bold text-slate-900 block">Atau pindai dari dompet ponsel</span>
                <span className="block">MetaMask, Rabby, atau dompet EVM lain. Pastikan jaringan Polygon Amoy dan token {payCoin}.</span>
                <div className="rounded-lg bg-slate-50 border border-slate-200 p-2 font-mono text-[10px] text-slate-700 break-all">
                  {SMART_CONTRACT.address}
                </div>
                <button
                  type="button"
                  onClick={handleCopyAddress}
                  className="flex items-center gap-1 text-xs text-emerald-700 hover:text-emerald-800 font-semibold cursor-pointer"
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span>{copied ? 'Alamat tersalin' : 'Salin alamat kontrak'}</span>
                </button>
              </div>
            </div>

            <p className="text-[11px] text-slate-500 text-center">
              {useOnchain
                ? `Gas dibayar dengan POL uji dari dompet Anda. Butuh saldo ${MOCK_USDC_SYMBOL} dan sedikit POL di Polygon Amoy.`
                : `Gas dibayar Paymaster Balai (ERC-4337). Anda hanya membutuhkan saldo ${payCoin}.`}
            </p>
          </div>
        )}

        {/* Step 4: Success Confirmation */}
        {step === 4 && (
          <div className="mt-5 space-y-5 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-800">
              <Ticket className="h-7 w-7" />
            </div>

            <div>
              <h4 className="font-display text-2xl font-bold text-[#1B382B]">
                Pembayaran & Penerbitan Tiket Berhasil!
              </h4>
              <p className="mt-1 text-xs text-slate-600 max-w-sm mx-auto">
                {isOnChainResult
                  ? `${ticketCount} tiket masuk ERC-721 terikat NIK telah dikonfirmasi on-chain di Polygon Amoy dengan kuota resmi ${destination.parkAuthority}.`
                  : `${ticketCount} tiket masuk terikat NIK dibayar dengan ${payCoin} dan dicatat di buku besar simulasi lokal (smart contract testnet belum di-deploy).`}
              </p>
            </div>

            {/* Receipt Box */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-left text-xs space-y-2">
              <div className="flex justify-between text-slate-600">
                <span>Nomor Pesanan</span>
                <span className="font-mono text-slate-900 font-bold">{orderId}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Status Pencatatan</span>
                <span className={`font-bold ${isOnChainResult ? 'text-emerald-700' : 'text-amber-700'}`}>
                  {isOnChainResult ? 'On-Chain (Polygon Amoy)' : 'Simulasi Lokal (Off-Chain)'}
                </span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>{isOnChainResult ? 'Transaksi On-Chain' : 'Hash Referensi (Simulasi)'}</span>
                <span className="font-mono text-emerald-800 font-bold">
                  {txHashResult ? `${txHashResult.slice(0, 10)}...${txHashResult.slice(-6)}` : '—'}
                </span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Standar Token</span>
                <span className="font-mono text-purple-700 font-bold">
                  {isOnChainResult ? 'ERC-721 TPASS (Polygon Amoy)' : 'ERC-721 (Rancangan Amoy)'}
                </span>
              </div>
              {isOnChainResult && chainTokenIds.length > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>Token ID On-Chain</span>
                  <span className="font-mono text-slate-900 font-bold">{chainTokenIds.map((id) => `#${id}`).join(', ')}</span>
                </div>
              )}
              <div className="flex justify-between text-slate-600">
                <span>Destinasi</span>
                <span className="text-slate-900 font-semibold">{destination.shortName}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Jadwal Masuk</span>
                <span className="text-slate-900">{visitDate} · {slotTime} {destination.timezone}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Token Pembayaran</span>
                <span className="font-mono text-slate-900">
                  {isOnChainResult && useOnchain ? `${MOCK_USDC_SYMBOL} (token uji)` : coin.name === payCoin ? payCoin : `${coin.name} (${payCoin})`}
                </span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-2 text-slate-800 font-bold">
                <span>Total Dibayar</span>
                <span className="font-mono text-[#244436]">{isOnChainResult && useOnchain ? payAmountText : formatToken(tokenAmount, payCoin)}</span>
              </div>
            </div>

            {isOnChainResult && txHashResult && (
              <a
                href={`${POLYGON_AMOY.explorerBaseUrl}/tx/${txHashResult}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-emerald-800 hover:underline"
              >
                <span>Verifikasi transaksi di PolygonScan Amoy</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </a>
            )}

            <button
              type="button"
              onClick={() => {
                sound.tap();
                handleComplete();
              }}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#244436] hover:bg-[#1A3328] py-3 text-xs font-bold text-white shadow-md cursor-pointer"
            >
              <span>Buka Tiket Saya</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
