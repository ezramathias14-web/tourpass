import React, { useCallback, useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { DESTINATIONS, Destination, SmartPass } from './data/destinations';
import { Navbar } from './components/Navbar';
import { Hero } from './components/Hero';
import { DestinationCard } from './components/DestinationCard';
import { DestinationDetailModal } from './components/DestinationDetailModal';
import { ArchipelagoMap } from './components/ArchipelagoMap';
import { CheckoutModal } from './components/CheckoutModal';
import { SmartPassTicket } from './components/SmartPassTicket';
import { ResaleModal } from './components/ResaleModal';
import { GatekeeperScanner } from './components/GatekeeperScanner';
import { ResaleMarket } from './components/ResaleMarket';
import { ONCHAIN_ENABLED } from './utils/tourPassOnchain';
import { OrdersHistoryModal } from './components/OrdersHistoryModal';
import { GateQRModal } from './components/GateQRModal';
import { BrandLogo } from './components/BrandLogo';
import { BlockchainExplorer } from './components/BlockchainExplorer';
import { WalletModal } from './components/WalletModal';
import { TxDetailsModal } from './components/TxDetailsModal';
import { AntiCaloCenter } from './components/AntiCaloCenter';
import {
  ANTI_CALO_RULES,
  AntiCaloStats,
  INITIAL_ANTI_CALO_STATS,
  ScalperReport
} from './data/antiCalo';
import { BlockchainBlock, BlockchainTransaction } from './data/blockchain';
import { sound } from './utils/sound';
import { INITIAL_STABLE_BALANCES, StableBalances } from './data/stablecoins';
import { DEMO_WALLET } from './data/demo';
import { api, API_MODE, AppState, clearWalletAuthSession, hasWalletAuthSession } from './api/client';
import {
  POLYGON_AMOY,
  Web3ActionError,
  connectInjectedWallet,
  fetchNativePolBalance,
  getInjectedProvider,
  signAuthChallengeWithWallet
} from './utils/web3';
import {
  ShieldCheck,
  Leaf,
  Info,
  CheckCircle2,
  PhoneCall,
  Ticket,
  Bot,
  IdCard,
  Ban,
  ArrowRight,
  ArrowLeft,
  Shield,
  AlertTriangle
} from 'lucide-react';

export default function App() {
  // Navigation & View Tabs
  const [activeTab, setActiveTab] = useState<'explore' | 'wallet' | 'gate' | 'shield' | 'blockchain'>('explore');

  // Search & Filter State
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'all' | 'heritage' | 'volcano' | 'marine' | 'nature' | 'culture'>('all');
  const [selectedSort, setSelectedSort] = useState<'all' | 'scarce' | 'low' | 'popular'>('all');
  const [selectedDateIndex, setSelectedDateIndex] = useState(0);
  const [guestCount, setGuestCount] = useState(1);

  // Sound toggle
  const [soundMuted, setSoundMuted] = useState(false);

  // Web3 Wallet State (Demo Simulasi atau MetaMask Polygon Amoy)
  const [walletModalOpen, setWalletModalOpen] = useState(false);
  const [walletAddress, setWalletAddress] = useState(DEMO_WALLET);
  const [walletMode, setWalletMode] = useState<'demo' | 'metamask'>('demo');
  const [walletChainHex, setWalletChainHex] = useState<string>(POLYGON_AMOY.chainHex);
  const [balanceMatic, setBalanceMatic] = useState(0);
  const [stableBalances, setStableBalances] = useState<StableBalances>(INITIAL_STABLE_BALANCES);
  const [network, setNetwork] = useState('Polygon Amoy');

  // Data dari backend (/api/state)
  const [passes, setPasses] = useState<SmartPass[]>([]);
  const [quotas, setQuotas] = useState<AppState['quotas']>([]);
  const [blocks, setBlocks] = useState<BlockchainBlock[]>([]);
  const [transactions, setTransactions] = useState<BlockchainTransaction[]>([]);
  const [antiCaloStats, setAntiCaloStats] = useState<AntiCaloStats>(INITIAL_ANTI_CALO_STATS);
  const [scalperReports, setScalperReports] = useState<ScalperReport[]>([]);
  const [selectedTx, setSelectedTx] = useState<BlockchainTransaction | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Selected Pass in Wallet
  const [activePassId, setActivePassId] = useState<number>(1042);

  // Modals state
  const [detailDest, setDetailDest] = useState<Destination | null>(null);
  const [checkoutDest, setCheckoutDest] = useState<Destination | null>(null);
  const [checkoutSlot, setCheckoutSlot] = useState<string>('05:30');
  const [resalePass, setResalePass] = useState<SmartPass | null>(null);
  const [ordersModalOpen, setOrdersModalOpen] = useState(false);
  const [gateModalPass, setGateModalPass] = useState<SmartPass | null>(null);
  const [transferToast, setTransferToast] = useState<string | null>(null);

  const [dataVersion, setDataVersion] = useState(0); // naik setiap data dimuat ulang (dipakai bursa jual-ulang)
  const showToast = (message: string, ms = 4000) => {
    setTransferToast(message);
    setTimeout(() => setTransferToast(null), ms);
  };

  /** Muat ulang semua data dari server; dipanggil setelah setiap aksi yang mengubah data. */
  const refresh = useCallback(async () => {
    try {
      if (walletMode === 'demo' && !hasWalletAuthSession(walletAddress)) {
        await api.getDemoSession(walletAddress).catch(() => undefined);
      }
      const s = await api.getState(walletAddress);
      setPasses(s.passes);
      setQuotas(s.quotas);
      setBlocks(s.blocks);
      setTransactions(s.transactions);
      setAntiCaloStats(s.stats);
      setScalperReports(s.reports);
      setStableBalances(s.wallet.balances);
      setDataVersion((v) => v + 1);
      if (walletMode === 'metamask') {
        const pol = await fetchNativePolBalance(walletAddress);
        setBalanceMatic(pol);
      } else {
        setBalanceMatic(s.wallet.matic);
      }
      setLoadError(null);
    } catch {
      setLoadError(API_MODE === 'local' ? 'Data demo di browser tidak dapat dimuat. Coba muat ulang halaman.' : 'Tidak dapat terhubung ke server TourPass. Pastikan server berjalan (npm run dev).');
    } finally {
      setLoading(false);
    }
  }, [walletAddress, walletMode]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(() => {
    if (walletMode !== 'metamask') return;
    const provider = getInjectedProvider();
    if (!provider?.on || !provider?.removeListener) return;

    const handleAccounts = (accounts: unknown) => {
      const list = Array.isArray(accounts) ? (accounts as string[]) : [];
      if (!list[0] || list[0].toLowerCase() !== walletAddress.toLowerCase()) {
        clearWalletAuthSession();
        setWalletMode('demo');
        setWalletAddress(DEMO_WALLET);
        showToast(
          list[0]
            ? 'Akun MetaMask berubah. Silakan hubungkan & tanda tangani ulang untuk verifikasi akun baru.'
            : 'Koneksi MetaMask terputus. Kembali ke Dompet Demo (Simulasi).'
        );
      }
    };
    const handleChain = (chainId: unknown) => {
      if (typeof chainId === 'string') setWalletChainHex(chainId);
    };

    provider.on('accountsChanged', handleAccounts);
    provider.on('chainChanged', handleChain);
    return () => {
      provider.removeListener?.('accountsChanged', handleAccounts);
      provider.removeListener?.('chainChanged', handleChain);
    };
  }, [walletMode, walletAddress]);

  const handleConnectMetaMask = async (): Promise<string | null> => {
    try {
      const res = await connectInjectedWallet();
      const challenge = await api.getWalletChallenge(res.address);
      const signature = await signAuthChallengeWithWallet(res.address, challenge.message);
      const verified = await api.verifyWalletSignature({
        address: res.address,
        nonce: challenge.nonce,
        signature
      });
      setWalletMode('metamask');
      setWalletAddress(verified.address);
      setWalletChainHex(res.chainIdHex);
      setBalanceMatic(res.polBalance);
      setNetwork('Polygon Amoy');
      sound.success();
      showToast(`MetaMask terverifikasi: ${verified.address.slice(0, 6)}...${verified.address.slice(-4)} (Polygon Amoy)`);
      return null;
    } catch (err) {
      sound.error();
      if (err instanceof Web3ActionError) return err.message;
      if (err instanceof Error) return err.message;
      return 'Gagal memverifikasi kepemilikan dompet MetaMask.';
    }
  };

  const handleUseDemoWallet = async () => {
    sound.tap();
    clearWalletAuthSession();
    setWalletMode('demo');
    setWalletAddress(DEMO_WALLET);
    setWalletChainHex(POLYGON_AMOY.chainHex);
    await api.getDemoSession(DEMO_WALLET).catch(() => undefined);
    showToast('Beralih ke Dompet Demo (Simulasi Lokal).');
  };

  // Available Dates for booking
  const availableDates = [
    { label: 'Besok, 8 Okt', sub: 'Rekomendasi' },
    { label: 'Kamis, 9 Okt', sub: 'Hari Kerja' },
    { label: 'Jumat, 10 Okt', sub: 'Akhir Pekan' },
    { label: 'Sabtu, 11 Okt', sub: 'Ramai' },
    { label: 'Minggu, 12 Okt', sub: 'Ramai' },
  ];
  const selectedDateLabel = availableDates[selectedDateIndex]?.label || availableDates[0].label;

  // User Profile
  const user = {
    name: 'Ezra M.',
    email: 'ezra@tourpass.id',
    phone: '0812-3456-7890',
    nik: '3308121205950001'
  };

  // Kuota live dari server untuk tanggal yang dipilih
  const destinations: Destination[] = DESTINATIONS.map((d) => {
    const q = quotas.find((x) => x.dest_id === d.id && x.visit_date === selectedDateLabel);
    return q ? { ...d, remainingQuota: q.remaining } : d;
  });

  const handleRequestFaucet = async () => {
    await api.faucet(walletAddress);
    await refresh();
  };

  // QR dinamis: kode diambil dari server (HMAC per 15 detik)
  const handleForceRefreshHash = useCallback(async (tokenId: number) => {
    try {
      const { code } = await api.getQr(tokenId);
      setPasses((prev) => prev.map((p) => (p.tokenId === tokenId ? { ...p, securityHash: code, refreshedAt: Date.now() } : p)));
    } catch {
      // QR lama tetap tampil; percobaan berikutnya 15 detik lagi
    }
  }, []);

  const handleToggleSound = () => {
    sound.muted = !soundMuted;
    setSoundMuted(!soundMuted);
    if (soundMuted) {
      sound.tap();
    }
  };

  const handleResetData = async () => {
    sound.tap();
    await api.reset();
    await refresh();
    setActivePassId(1042);
    setCheckoutDest(null);
    setDetailDest(null);
    setResalePass(null);
    setGateModalPass(null);
    setOrdersModalOpen(false);
    setWalletModalOpen(false);
    setSelectedTx(null);
    setActiveTab('explore');
    sound.success();
    showToast('Data tiket & simulasi blockchain berhasil di-reset ke kondisi awal.', 3500);
  };

  // Filtered destinations list
  let filteredDestinations = destinations.filter((d) => {
    const matchesCategory = selectedCategory === 'all' || d.category === selectedCategory;
    const matchesSearch =
      d.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      d.location.toLowerCase().includes(searchQuery.toLowerCase()) ||
      d.parkAuthority.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  if (selectedSort === 'low') {
    filteredDestinations = [...filteredDestinations].sort((a, b) => a.basePrice - b.basePrice);
  } else if (selectedSort === 'scarce') {
    filteredDestinations = [...filteredDestinations].sort((a, b) => a.remainingQuota / a.totalDailyQuota - b.remainingQuota / b.totalDailyQuota);
  } else if (selectedSort === 'popular') {
    filteredDestinations = [...filteredDestinations].sort((a, b) => (b.totalDailyQuota - b.remainingQuota) - (a.totalDailyQuota - a.remainingQuota));
  }

  // Action handlers
  const handleSelectSlot = (dest: Destination) => {
    sound.tap();
    const firstOpenSlot = dest.slots.find((s) => s.left > 0)?.time || dest.slots[0].time;
    setCheckoutSlot(firstOpenSlot);
    setCheckoutDest(dest);
  };

  const handleInstantBook = (dest: Destination) => {
    sound.mint();
    const firstOpenSlot = dest.slots.find((s) => s.left > 0)?.time || dest.slots[0].time;
    setCheckoutSlot(firstOpenSlot);
    setCheckoutDest(dest);
  };

  const handleCheckoutSuccess = async (result: { tokenIds: number[] }) => {
    await refresh();
    setActivePassId(result.tokenIds[0]);
    setCheckoutDest(null);
    setActiveTab('wallet');
  };

  /** Form sudah divalidasi di ResaleModal; di sini hanya menyimpan ke server. */
  const handleConfirmTransfer = async (pass: SmartPass, newHolder: { name: string; nik: string }, price: number) => {
    await api.transferPass(pass.tokenId, { wallet: walletAddress, ...newHolder, price });
    await refresh();
    setResalePass(null);
    showToast(`Tiket #${pass.tokenId} kini atas nama ${newHolder.name}. QR lama sudah tidak berlaku.`);
  };

  const handleSubmitReport = async (report: Omit<ScalperReport, 'id' | 'reportedAt' | 'status'>) => {
    const { id } = await api.submitReport(report);
    await refresh();
    showToast(`Laporan ${id} diterima dan diteruskan ke Balai pengelola.`);
  };

  const handleUnlist = (_pass: SmartPass) => {
    sound.tap();
  };

  const handleTransfer = (pass: SmartPass) => {
    sound.tap();
    setResalePass(pass);
  };

  const activePass = passes.find((p) => p.tokenId === activePassId) || passes[0];
  const activePassDest = DESTINATIONS.find((d) => d.id === activePass?.destId) || DESTINATIONS[0];

  return (
    <div className="app-shell bg-[#F8F6F0] min-h-screen flex flex-col font-sans text-slate-800">
      {/* Sticky Top Navigation Bar */}
      <header className="sticky top-0 z-50 transition-all">
        <Navbar
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          passCount={passes.filter((p) => p.status !== 'redeemed').length}
          userName={user.name}
          userAddress={user.phone}
          walletAddress={walletAddress}
          walletMode={walletMode}
          balanceMatic={balanceMatic}
          network={network}
          onOpenWalletModal={() => setWalletModalOpen(true)}
          onOpenOrders={() => setOrdersModalOpen(true)}
          soundMuted={soundMuted}
          onToggleSound={handleToggleSound}
          onResetData={handleResetData}
          onQuickBook={() => handleInstantBook(DESTINATIONS[0])}
        />
      </header>

      {/* Main Container with smooth Framer Motion editorial tab transitions */}
      <main className="content-wrap flex-1 py-4 sm:py-8">
        {loadError && (
          <div className="mb-4 flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-800">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span className="flex-1">{loadError}</span>
            <button type="button" onClick={refresh} className="rounded-lg bg-white border border-rose-300 px-2.5 py-1 cursor-pointer">
              Coba lagi
            </button>
          </div>
        )}
        <AnimatePresence mode="wait">
          {/* VIEW 1: EXPLORE / JELAJAH */}
          {activeTab === 'explore' && (
            <motion.div
              key="explore"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            >
            {/* Hero Section with Architectural Arch Window & Clean Search */}
            <Hero
              searchQuery={searchQuery}
              setSearchQuery={setSearchQuery}
              selectedCategory={selectedCategory}
              setSelectedCategory={setSelectedCategory}
              selectedDateIndex={selectedDateIndex}
              setSelectedDateIndex={setSelectedDateIndex}
              guestCount={guestCount}
              setGuestCount={setGuestCount}
              selectedSort={selectedSort}
              setSelectedSort={setSelectedSort}
              availableDates={availableDates}
              onTriggerSearch={() => {
                const el = document.getElementById('destinations-grid');
                if (el) el.scrollIntoView({ behavior: 'smooth' });
              }}
              onViewSpotlightDestination={(destId) => {
                const found = destinations.find((d) => d.id === destId);
                if (found) setDetailDest(found);
              }}
            />

            {/* Anti-Calo guarantee strip */}
            <section className="mb-8 rounded-3xl bg-[#1B382B] text-white p-5 sm:p-7 shadow-md">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                <div className="max-w-md">
                  <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-300">
                    <ShieldCheck className="w-4 h-4" />
                    <span>Jaminan Anti-Calo</span>
                  </div>
                  <h2 className="font-display text-xl sm:text-2xl font-bold mt-1">
                    Harga resmi, untuk wisatawan asli. Bukan untuk calo.
                  </h2>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 flex-1 lg:max-w-2xl">
                  <div className="rounded-2xl bg-white/10 border border-white/15 p-3">
                    <IdCard className="w-4 h-4 text-emerald-300" />
                    <span className="block text-xs font-bold mt-1.5">1 NIK = 1 tiket</span>
                    <span className="block text-[11px] text-emerald-100/80">Nama & NIK dicocokkan KTP di gerbang</span>
                  </div>
                  <div className="rounded-2xl bg-white/10 border border-white/15 p-3">
                    <Ban className="w-4 h-4 text-emerald-300" />
                    <span className="block text-xs font-bold mt-1.5">Tanpa mark-up</span>
                    <span className="block text-[11px] text-emerald-100/80">Pengalihan maks. harga beli asli</span>
                  </div>
                  <div className="rounded-2xl bg-white/10 border border-white/15 p-3">
                    <Bot className="w-4 h-4 text-emerald-300" />
                    <span className="block text-xs font-bold mt-1.5">{antiCaloStats.botsBlocked.toLocaleString('id-ID')} bot diblokir</span>
                    <span className="block text-[11px] text-emerald-100/80">Maks. {ANTI_CALO_RULES.maxTicketsPerOrder} tiket per transaksi</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    sound.tap();
                    setActiveTab('shield');
                  }}
                  className="shrink-0 flex items-center justify-center gap-1.5 rounded-xl bg-white text-[#1B382B] hover:bg-emerald-50 px-4 py-2.5 text-xs font-bold cursor-pointer"
                >
                  <span>Pusat Anti-Calo</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </section>

            {/* Interactive Archipelago Geographic Map with Real Photos & Google Maps */}
            <ArchipelagoMap
              destinations={destinations}
              onSelectDestination={(d) => setDetailDest(d)}
              onBookDestination={handleInstantBook}
            />

            {/* Destination Catalog Grid Section */}
            <div className="mt-8 mb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4" id="destinations-grid">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#D96549]">
                  <Leaf className="w-3.5 h-3.5" />
                  <span>Katalog Resmi Nusantara</span>
                </div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#1B382B] tracking-tight mt-1">
                  Pilihan Destinasi & Kuota Terbuka
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 mt-1 max-w-xl">
                  {filteredDestinations.length} dari {DESTINATIONS.length} cagar budaya & taman nasional terhubung ke sistem tiket resmi TourPass.
                </p>
              </div>

              <div className="text-xs text-slate-500 font-medium bg-white px-3 py-1.5 rounded-full border border-slate-200">
                Pembaruan kuota live · {passes.length} tiket di profil Anda
              </div>
            </div>

            {filteredDestinations.length === 0 ? (
              <div className="rounded-3xl bg-white border border-slate-200 p-12 text-center my-8">
                <h3 className="font-display text-xl font-bold text-slate-800">
                  Tidak ada destinasi yang cocok
                </h3>
                <p className="text-xs sm:text-sm text-slate-500 mt-1">
                  Coba gunakan kata kunci pencarian lain atau pilih kategori yang berbeda.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-16">
                {filteredDestinations.map((dest) => (
                  <DestinationCard
                    key={dest.id}
                    destination={dest}
                    onSelectSlot={handleSelectSlot}
                    onInstantBook={handleInstantBook}
                    onViewDetails={(d) => setDetailDest(d)}
                  />
                ))}
              </div>
            )}

            {/* Conservation & Stewardship Transparency Card */}
            <div className="rounded-3xl bg-white border border-[#E5DFD5] p-6 sm:p-10 shadow-sm mb-12">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#244436] mb-2">
                <ShieldCheck className="w-4 h-4 text-[#244436]" />
                <span>Komitmen Konservasi & Pemulihan Ekosistem</span>
              </div>
              <h3 className="font-display text-xl sm:text-2xl font-bold text-[#1B382B] mb-3">
                Ke mana dana tiket Anda dialokasikan?
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed max-w-3xl font-sans">
                Setiap tiket yang Anda pesan mencakup biaya masuk resmi, premi asuransi jiwa PT Jasa Raharja Putera, dan kontribusi pemeliharaan langsung ke balai konservasi. Dana ini digunakan untuk perbaikan jalur pendakian, gaji ranger pemandu lokal, restorasi drainase stupa candi, dan pelestarian satwa langka.
              </p>
            </div>
          </motion.div>
        )}

        {/* VIEW 2: TIKET SAYA (WALLET) */}
        {activeTab === 'wallet' && (
          <motion.div
            key="wallet"
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="py-4"
          >
            <div className="mb-6">
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#1B382B]">
                Tiket & Pas Masuk Aktif
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 mt-1">
                Tunjukkan QR code pada e-tiket di bawah ini ke petugas pos pemeriksaan saat tiba di lokasi.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Left Rail: List of User's Tickets */}
              <div className="lg:col-span-4 space-y-3">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400 block px-1">
                  Daftar Tiket Anda ({passes.length})
                </span>

                {passes.map((p) => {
                  const dest = DESTINATIONS.find((d) => d.id === p.destId);
                  const isSelected = p.tokenId === activePass?.tokenId;
                  return (
                    <button
                      key={p.tokenId}
                      type="button"
                      onClick={() => {
                        sound.tap();
                        setActivePassId(p.tokenId);
                      }}
                      className={`w-full flex items-center gap-3 p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-white border-[#244436] shadow-md ring-1 ring-[#244436]'
                          : 'bg-white/70 border-slate-200 hover:bg-white text-slate-700'
                      }`}
                    >
                      <div className="h-12 w-12 rounded-xl overflow-hidden bg-slate-200 shrink-0">
                        <img src={dest?.imageUrl} alt={dest?.shortName} className="h-full w-full object-cover" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <span className="font-bold text-sm text-slate-900 block truncate">
                          {dest?.shortName}
                        </span>
                        <span className="text-xs text-slate-500 block mt-0.5">
                          {p.visitDate} · {p.slotTime}
                        </span>
                      </div>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                        p.status === 'redeemed'
                          ? 'bg-slate-100 text-slate-500'
                          : 'bg-emerald-100 text-emerald-800'
                      }`}>
                        {p.status === 'redeemed' ? 'Dipakai' : 'Siap Masuk'}
                      </span>
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => {
                    sound.tap();
                    setActiveTab('explore');
                  }}
                  className="w-full py-3 px-4 rounded-2xl border border-dashed border-[#244436]/40 hover:border-[#244436] bg-white text-[#244436] text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer"
                >
                  <Ticket className="w-4 h-4" />
                  <span>Pesan Tiket Destinasi Lain</span>
                </button>
              </div>

              {/* Center Stage: Authentic Boarding Pass */}
              <div className="lg:col-span-5 flex justify-center">
                {!activePass && (
                  <div className="w-full max-w-md rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center text-xs text-slate-500">
                    {loading ? 'Memuat tiket dari server…' : 'Belum ada tiket di dompet ini.'}
                  </div>
                )}
                {activePass && activePassDest && (
                  <SmartPassTicket
                    pass={activePass}
                    destination={activePassDest}
                    onOpenResale={(p) => setResalePass(p)}
                    onTransfer={handleTransfer}
                    onUnlist={handleUnlist}
                    onOpenGateQR={(p) => setGateModalPass(p)}
                    onRefreshHash={handleForceRefreshHash}
                  />
                )}
              </div>

              {/* Right Side: Entry Gate SOP & Ranger Guidelines (No crypto, no overflow!) */}
              <div className="lg:col-span-3 space-y-4">
                <div className="rounded-2xl bg-white border border-[#E5DFD5] p-5 shadow-xs">
                  <h3 className="font-bold text-sm text-[#1B382B] flex items-center gap-2 mb-3">
                    <Info className="w-4 h-4 text-[#244436]" />
                    <span>Petunjuk Masuk Gerbang</span>
                  </h3>
                  <div className="space-y-3 text-xs text-slate-600">
                    <div className="flex items-start gap-2">
                      <span className="h-5 w-5 rounded-full bg-emerald-50 text-emerald-800 font-bold flex items-center justify-center text-[10px] shrink-0 mt-0.5">
                        1
                      </span>
                      <span>Hadir 30 menit sebelum jadwal sesi masuk <strong>{activePass?.slotTime ?? "-"}</strong>.</span>
                    </div>
                    <div className="flex items-start gap-2">
                      <span className="h-5 w-5 rounded-full bg-emerald-50 text-emerald-800 font-bold flex items-center justify-center text-[10px] shrink-0 mt-0.5">
                        2
                      </span>
                      <span>Bawa KTP/Paspor asli sesuai NIK di tiket. <strong>NIK berbeda = ditolak masuk</strong>, termasuk tiket yang dibeli dari calo.</span>
                    </div>
                    <div className="flex items-start gap-2">
                      <span className="h-5 w-5 rounded-full bg-emerald-50 text-emerald-800 font-bold flex items-center justify-center text-[10px] shrink-0 mt-0.5">
                        3
                      </span>
                      <span>Tunjukkan QR code di layar ponsel kepada petugas loket gerbang masuk.</span>
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl bg-white border border-[#E5DFD5] p-5 shadow-xs text-xs space-y-3">
                  <h3 className="font-bold text-sm text-[#1B382B] flex items-center gap-2">
                    <PhoneCall className="w-4 h-4 text-[#D96549]" />
                    <span>Bantuan Petugas Balai</span>
                  </h3>
                  <p className="text-slate-600">
                    Pos pengaduan ranger dan pemandu bersertifikasi resmi siaga di setiap pos retribusi.
                  </p>
                  <div className="pt-2 border-t border-slate-100 text-slate-500 font-mono text-[11px]">
                    Pos Pemeriksaan 01 · Bromo Tengger
                  </div>
                </div>
              </div>
            </div>

            {ONCHAIN_ENABLED && (
              <div className="mt-6">
                <ResaleMarket
                  destinations={DESTINATIONS}
                  walletAddress={walletAddress}
                  walletMode={walletMode}
                  refreshKey={dataVersion}
                  onPurchased={async (message) => {
                    await refresh();
                    showToast(message, 6000);
                  }}
                />
              </div>
            )}
          </motion.div>
        )}

        {/* VIEW 3: LOKET PETUGAS GERBANG (RANGER SCANNER) */}
        {activeTab === 'gate' && (
          <motion.div
            key="gate"
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="py-4"
          >
            <div className="mb-6 rounded-3xl border border-amber-200/80 bg-amber-50/70 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#1B382B] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-white mb-2">
                  <Shield className="w-3.5 h-3.5 text-emerald-300" />
                  <span>Area Khusus Petugas Gerbang</span>
                </span>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#1B382B]">
                  Loket Pemindai Petugas Gerbang
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 mt-1">
                  Mode terpisah khusus petugas ranger pos retribusi resmi untuk memverifikasi QR dinamis & mencocokkan KTP pengunjung.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  sound.tap();
                  setActiveTab('explore');
                }}
                className="shrink-0 inline-flex items-center justify-center gap-2 rounded-xl border border-[#1B382B]/25 bg-white hover:bg-stone-50 px-4 py-2.5 text-xs font-bold text-[#1B382B] transition-colors cursor-pointer shadow-2xs"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Kembali ke Halaman Pembeli</span>
              </button>
            </div>

            <GatekeeperScanner
              passes={passes}
              destinations={destinations}
              onScanned={refresh}
              walletMode={walletMode}
            />
          </motion.div>
        )}

        {/* VIEW: PUSAT ANTI-CALO */}
        {activeTab === 'shield' && (
          <motion.div
            key="shield"
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="py-4"
          >
            <AntiCaloCenter
              passes={passes}
              destinations={DESTINATIONS}
              stats={antiCaloStats}
              reports={scalperReports}
              onSubmitReport={handleSubmitReport}
              onDataChanged={refresh}
            />
          </motion.div>
        )}

        {/* VIEW 4: BUKU BESAR & SMART CONTRACT EXPLORER (TUGAS BLOCKCHAIN) */}
        {activeTab === 'blockchain' && (
          <motion.div
            key="blockchain"
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="py-2"
          >
            <BlockchainExplorer
              blocks={blocks}
              transactions={transactions}
              passes={passes}
              destinations={DESTINATIONS}
              onSelectTx={(tx) => setSelectedTx(tx)}
              walletAddress={walletAddress}
            />
          </motion.div>
        )}
        </AnimatePresence>
      </main>

      {/* P2P Transfer Toast Notification */}
      {transferToast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 rounded-2xl border border-emerald-300 bg-white px-5 py-3 text-xs font-semibold text-emerald-900 shadow-2xl">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          <span>{transferToast}</span>
        </div>
      )}

      {/* Modals */}
      <DestinationDetailModal
        key={detailDest?.id ?? 'none'}
        destination={detailDest}
        availableDates={availableDates}
        onClose={() => setDetailDest(null)}
        onBook={(d, slotTime, visitDateLabel, count) => {
          setDetailDest(null);
          if (slotTime) setCheckoutSlot(slotTime);
          if (count) setGuestCount(count);
          if (visitDateLabel) {
            const foundIdx = availableDates.findIndex((ad) => ad.label === visitDateLabel);
            if (foundIdx !== -1) setSelectedDateIndex(foundIdx);
          }
          setCheckoutDest(d);
        }}
      />

      {checkoutDest && (
      <CheckoutModal
        key={checkoutDest.id}
        destination={checkoutDest}
        slotTime={checkoutSlot}
        visitDate={availableDates[selectedDateIndex]?.label || availableDates[0].label}
        guestCount={guestCount}
        userName={user.name}
        userEmail={user.email}
        existingPasses={passes}
        walletAddress={walletAddress}
        walletMode={walletMode}
        stableBalances={stableBalances}
        onTopUp={handleRequestFaucet}
        onClose={() => setCheckoutDest(null)}
        onDataChanged={refresh}
        onSuccess={handleCheckoutSuccess}
      />
      )}

      {resalePass && (
        <ResaleModal
          key={resalePass.tokenId}
          pass={resalePass}
          destination={DESTINATIONS.find((d) => d.id === resalePass.destId) || DESTINATIONS[0]}
          allPasses={passes}
          onClose={() => setResalePass(null)}
          onConfirmTransfer={handleConfirmTransfer}
          onRejected={refresh}
          walletAddress={walletAddress}
          walletMode={walletMode}
          onOnchainDone={async (message) => {
            await refresh();
            setResalePass(null);
            showToast(message);
          }}
        />
      )}

      <OrdersHistoryModal
        isOpen={ordersModalOpen}
        onClose={() => setOrdersModalOpen(false)}
        passes={passes}
        destinations={DESTINATIONS}
        userAddress={user.phone}
      />

      <GateQRModal
        isOpen={Boolean(gateModalPass)}
        pass={passes.find((p) => p.tokenId === gateModalPass?.tokenId) || gateModalPass}
        destination={DESTINATIONS.find((d) => d.id === gateModalPass?.destId) || null}
        onClose={() => setGateModalPass(null)}
        onForceRefreshHash={handleForceRefreshHash}
      />

      {/* Web3 Wallet Modal */}
      <WalletModal
        isOpen={walletModalOpen}
        onClose={() => setWalletModalOpen(false)}
        walletAddress={walletAddress}
        walletMode={walletMode}
        walletChainHex={walletChainHex}
        balanceMatic={balanceMatic}
        stableBalances={stableBalances}
        network={network}
        onSwitchNetwork={(net) => setNetwork(net)}
        onRequestFaucet={handleRequestFaucet}
        onConnectMetaMask={handleConnectMetaMask}
        onUseDemoWallet={handleUseDemoWallet}
        passCount={passes.filter((p) => p.status !== 'redeemed').length}
      />

      {/* Transaction Details Inspector Modal */}
      <TxDetailsModal
        transaction={selectedTx}
        onClose={() => setSelectedTx(null)}
      />

      {/* Clean, Human Footer matching reference */}
      <footer className="mt-auto border-t border-[#E5DFD5] bg-white py-10 text-xs text-slate-600">
        <div className="content-wrap flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-3">
            <BrandLogo size={28} showText={true} />
            <span className="text-slate-400">·</span>
            <span className="text-slate-500">Tiket Resmi Anti-Calo Taman Nasional Nusantara</span>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-slate-500">
            <span>Balai Konservasi Borobudur</span>
            <span>Balai Besar TNBTS</span>
            <span>Balai TN Komodo</span>
            <span>BLUD Raja Ampat</span>
            <button
              type="button"
              onClick={() => {
                sound.tap();
                setActiveTab('gate');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="inline-flex items-center gap-1.5 font-semibold text-[#1B382B] hover:text-[#C25336] transition-colors cursor-pointer"
            >
              <Shield className="w-3.5 h-3.5" />
              <span>Akses Khusus Petugas (Loket Gerbang)</span>
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
