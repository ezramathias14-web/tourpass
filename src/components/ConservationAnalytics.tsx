import React, { useState, useMemo } from 'react';
import { 
  ResponsiveContainer, 
  AreaChart, 
  Area, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  PieChart, 
  Pie, 
  Cell, 
  BarChart, 
  Bar, 
  Legend 
} from 'recharts';
import { 
  Trees, 
  Sprout, 
  ShieldCheck, 
  TrendingUp, 
  Coins, 
  Layers, 
  ExternalLink, 
  ArrowUpRight, 
  CheckCircle2, 
  Activity, 
  Heart, 
  Sparkles, 
  Clock, 
  Fish, 
  Mountain,
  Database,
  RefreshCw,
  Copy
} from 'lucide-react';
import { SmartPass, Destination } from '../data/destinations';
import { BlockchainTransaction, SMART_CONTRACT } from '../data/blockchain';
import { sound } from '../utils/sound';
import { IS_CONTRACT_DEPLOYED, DEPLOYED_CONTRACT_ADDRESS } from '../utils/web3';

interface Props {
  passes: SmartPass[];
  destinations: Destination[];
  transactions: BlockchainTransaction[];
  onSelectTx?: (tx: BlockchainTransaction) => void;
}

// Nature Conservation Projects funded by smart contract treasury
export interface ConservationProject {
  id: string;
  name: string;
  nationalPark: string;
  category: 'Satwa Langka' | 'Restorasi Hutan' | 'Terumbu Karang' | 'Cagar Budaya';
  targetAmount: number;
  allocatedAmount: number;
  impactMetrics: {
    label: string;
    value: string;
  }[];
  beneficiaries: string;
  color: string;
  iconType: 'mountain' | 'fish' | 'trees' | 'sprout';
  contractProof: string;
}

const CONSERVATION_PROJECTS: ConservationProject[] = [
  {
    id: 'proj-komodo',
    name: 'Pelestarian Habitat Komodo & Patroli Laut',
    nationalPark: 'Balai Taman Nasional Komodo',
    category: 'Satwa Langka',
    targetAmount: 85000000,
    allocatedAmount: 69400000,
    impactMetrics: [
      { label: 'Area Patroli Inti', value: '181.000 Ha' },
      { label: 'Populasi Komodo Dipantau', value: '3.156 Ekor' },
      { label: 'Jam Patroli Ranger', value: '740 Jam' }
    ],
    beneficiaries: 'Masyarakat Kampung Komodo & Ranger TN',
    color: '#10B981', // Emerald
    iconType: 'trees',
    contractProof: '0x3d92...1234/komodo-sanctuary'
  },
  {
    id: 'proj-bromo',
    name: 'Restorasi Ekosistem Kaldera & Edelweiss Jawa',
    nationalPark: 'Balai Besar TN. Bromo Tengger Semeru',
    category: 'Restorasi Hutan',
    targetAmount: 60000000,
    allocatedAmount: 51200000,
    impactMetrics: [
      { label: 'Bibit Edelweiss Ditanam', value: '6.450 Bibit' },
      { label: 'Restorasi Kaldera Pasir', value: '45 Hektar' },
      { label: 'Sensor Titik Api Kebakaran', value: '24 Sensor IoT' }
    ],
    beneficiaries: 'Kelompok Tani Konservasi Desa Ngadisari',
    color: '#D97706', // Amber/Ochre
    iconType: 'mountain',
    contractProof: '0x3d92...1234/bromo-caldera-eco'
  },
  {
    id: 'proj-rajaampat',
    name: 'Rehabilitasi Karang Keras & Suaka Penyu Belimbing',
    nationalPark: 'Kawasan Konservasi Perairan Kepulauan Raja Ampat',
    category: 'Terumbu Karang',
    targetAmount: 75000000,
    allocatedAmount: 58850000,
    impactMetrics: [
      { label: 'Struktur Karang Buatan (Spider)', value: '820 Unit' },
      { label: 'Tukik Penyu Dilepasliarkan', value: '1.430 Ekor' },
      { label: 'Penyelaman Monitoring', value: '320 Sesi' }
    ],
    beneficiaries: 'Komunitas Nelayan Adat Misool & Salawati',
    color: '#06B6D4', // Cyan/Ocean
    iconType: 'fish',
    contractProof: '0x3d92...1234/misool-reef-nursery'
  },
  {
    id: 'proj-borobudur',
    name: 'Preservasi Mikroklimat Batu & Sabuk Hijau Candi',
    nationalPark: 'Balai Konservasi Kebudayaan Borobudur',
    category: 'Cagar Budaya',
    targetAmount: 45000000,
    allocatedAmount: 38200000,
    impactMetrics: [
      { label: 'Monitoring Lumut Batu', value: '100% Relief' },
      { label: 'Pohon Penghalau Polusi', value: '1.200 Pohon' },
      { label: 'Stasiun Cuaca Mikro Presisi', value: '8 Unit' }
    ],
    beneficiaries: 'Kelestarian Warisan Dunia UNESCO & Warga Lokal',
    color: '#8B5CF6', // Purple/Heritage
    iconType: 'sprout',
    contractProof: '0x3d92...1234/borobudur-stone-care'
  },
  {
    id: 'proj-bunaken',
    name: 'Pembersihan Sampah Pesisir & Pembibitan Mangrove',
    nationalPark: 'Balai Taman Nasional Bunaken',
    category: 'Terumbu Karang',
    targetAmount: 35000000,
    allocatedAmount: 30800000,
    impactMetrics: [
      { label: 'Sampah Plastik Terangkat', value: '8,4 Ton' },
      { label: 'Bibit Mangrove Pesisir', value: '3.800 Pohon' },
      { label: 'Zona Larang Tangkap Terjaga', value: '12 Zona' }
    ],
    beneficiaries: 'Ranger Pulau Bunaken & Kelompok Sadar Wisata',
    color: '#0EA5E9', // Sky blue
    iconType: 'fish',
    contractProof: '0x3d92...1234/bunaken-mangrove-fund'
  }
];

export const ConservationAnalytics: React.FC<Props> = ({
  passes,
  destinations,
  transactions,
  onSelectTx
}) => {
  const [timeRange, setTimeRange] = useState<'24h' | '7d' | '30d' | 'all'>('7d');
  const [selectedProjectId, setSelectedProjectId] = useState<string>('all');
  const [copiedAddress, setCopiedAddress] = useState(false);

  const handleCopyTreasury = () => {
    navigator.clipboard.writeText(SMART_CONTRACT.treasuryAddress);
    setCopiedAddress(true);
    sound.tap();
    setTimeout(() => setCopiedAddress(false), 2000);
  };

  // Calculate real-time fund flows from live passes + historical baseline
  const {
    totalConservationFund,
    livePassContribution,
    resaleRoyaltyFund,
    primaryMintFund,
    totalTicketsSold
  } = useMemo(() => {
    // 35% of each primary ticket goes directly to nature conservation
    const livePassPrimary = passes.reduce((acc, p) => acc + (p.pricePaid * 0.35), 0);
    // 5% EIP-2981 royalty on secondary sales
    const livePassRoyalty = passes.filter(p => p.status === 'listed').reduce((acc, p) => acc + (p.pricePaid * 0.05), 0);
    
    // Historical base fund accumulated on chain (Rp 248.450.000)
    const baseFund = 248450000;
    const total = baseFund + livePassPrimary + livePassRoyalty;

    return {
      totalConservationFund: total,
      livePassContribution: livePassPrimary + livePassRoyalty,
      primaryMintFund: baseFund * 0.88 + livePassPrimary,
      resaleRoyaltyFund: baseFund * 0.12 + livePassRoyalty,
      totalTicketsSold: 2180 + passes.length
    };
  }, [passes]);

  // Real-time timeline data for AreaChart based on selected range
  const timelineData = useMemo(() => {
    if (timeRange === '24h') {
      return [
        { time: '00:00', primaryFund: 820000, royaltyFund: 95000, cumulative: 247100000, txCount: 18 },
        { time: '04:00', primaryFund: 540000, royaltyFund: 45000, cumulative: 247685000, txCount: 12 },
        { time: '08:00', primaryFund: 2850000, royaltyFund: 240000, cumulative: 250775000, txCount: 64 },
        { time: '12:00', primaryFund: 3950000, royaltyFund: 380000, cumulative: 255105000, txCount: 92 },
        { time: '16:00', primaryFund: 3120000, royaltyFund: 310000, cumulative: 258535000, txCount: 71 },
        { time: '20:00', primaryFund: 1980000, royaltyFund: 190000, cumulative: 260705000, txCount: 45 },
        { time: 'Sekarang', primaryFund: 1450000, royaltyFund: 140000, cumulative: totalConservationFund, txCount: 32 }
      ];
    } else if (timeRange === '7d') {
      return [
        { time: 'Sen', primaryFund: 11200000, royaltyFund: 1250000, cumulative: 212450000, txCount: 240 },
        { time: 'Sel', primaryFund: 13500000, royaltyFund: 1480000, cumulative: 227430000, txCount: 295 },
        { time: 'Rab', primaryFund: 9800000, royaltyFund: 980000, cumulative: 238210000, txCount: 210 },
        { time: 'Kam', primaryFund: 14200000, royaltyFund: 1620000, cumulative: 254030000, txCount: 315 },
        { time: 'Jum', primaryFund: 17800000, royaltyFund: 2100000, cumulative: 273930000, txCount: 410 },
        { time: 'Sab', primaryFund: 24500000, royaltyFund: 3200000, cumulative: 301630000, txCount: 560 },
        { time: 'Min (Live)', primaryFund: 21400000 + (livePassContribution * 0.7), royaltyFund: 2800000 + (livePassContribution * 0.3), cumulative: totalConservationFund, txCount: 485 + passes.length }
      ];
    } else if (timeRange === '30d') {
      return [
        { time: 'Minggu 1', primaryFund: 48500000, royaltyFund: 5200000, cumulative: 85400000, txCount: 1120 },
        { time: 'Minggu 2', primaryFund: 56200000, royaltyFund: 6400000, cumulative: 148000000, txCount: 1340 },
        { time: 'Minggu 3', primaryFund: 62400000, royaltyFund: 7800000, cumulative: 218200000, txCount: 1580 },
        { time: 'Minggu 4', primaryFund: 71200000, royaltyFund: 8900000, cumulative: totalConservationFund, txCount: 1820 }
      ];
    } else {
      return [
        { time: 'Jan', primaryFund: 32000000, royaltyFund: 3400000, cumulative: 35400000, txCount: 780 },
        { time: 'Feb', primaryFund: 41000000, royaltyFund: 4800000, cumulative: 81200000, txCount: 960 },
        { time: 'Mar', primaryFund: 54000000, royaltyFund: 6100000, cumulative: 141300000, txCount: 1250 },
        { time: 'Apr', primaryFund: 68000000, royaltyFund: 8200000, cumulative: 217500000, txCount: 1640 },
        { time: 'Mei (YTD)', primaryFund: 78500000, royaltyFund: 9400000, cumulative: totalConservationFund, txCount: 1980 }
      ];
    }
  }, [timeRange, totalConservationFund, livePassContribution, passes.length]);

  // Breakdown by National Park / Destination for BarChart
  const destinationFundData = useMemo(() => {
    return [
      {
        name: 'TN Komodo',
        shortName: 'Komodo',
        primaryMint: 58400000,
        royalty: 11000000,
        total: 69400000,
        tickets: 578,
        color: '#10B981'
      },
      {
        name: 'Raja Ampat',
        shortName: 'Raja Ampat',
        primaryMint: 49200000,
        royalty: 9650000,
        total: 58850000,
        tickets: 196,
        color: '#06B6D4'
      },
      {
        name: 'TNBTS (Bromo)',
        shortName: 'Bromo',
        primaryMint: 44500000,
        royalty: 6700000,
        total: 51200000,
        tickets: 1505,
        color: '#D97706'
      },
      {
        name: 'Borobudur',
        shortName: 'Borobudur',
        primaryMint: 32800000,
        royalty: 5400000,
        total: 38200000,
        tickets: 764,
        color: '#8B5CF6'
      },
      {
        name: 'TN Bunaken',
        shortName: 'Bunaken',
        primaryMint: 26500000,
        royalty: 4300000,
        total: 30800000,
        tickets: 410,
        color: '#0EA5E9'
      }
    ];
  }, []);

  // Pie chart data for Project allocation distribution
  const projectPieData = useMemo(() => {
    return CONSERVATION_PROJECTS.map(proj => ({
      name: proj.name,
      shortName: proj.nationalPark.replace('Balai ', '').replace('Taman Nasional ', 'TN '),
      value: proj.allocatedAmount,
      color: proj.color,
      category: proj.category
    }));
  }, []);

  // Filtered project list
  const displayedProjects = useMemo(() => {
    if (selectedProjectId === 'all') return CONSERVATION_PROJECTS;
    return CONSERVATION_PROJECTS.filter(p => p.id === selectedProjectId);
  }, [selectedProjectId]);

  // Live stream of ticket purchases routing funds into conservation
  const liveInflows = useMemo(() => {
    const fromPasses = passes.map((p, idx) => {
      const dest = destinations.find(d => d.id === p.destId);
      const conservationCut = Math.round(p.pricePaid * 0.35);
      return {
        id: `live-pass-${p.tokenId}`,
        timestamp: p.mintedAt || 'Baru Saja',
        tokenId: p.tokenId,
        destinationName: dest?.shortName || 'Taman Nasional',
        ticketPrice: p.pricePaid,
        conservationAmount: conservationCut,
        percentage: p.isOnChain ? '35% On-Chain Mint Split' : '35% Alokasi Konservasi (Simulasi)',
        txHash: p.txHash || `0x7b2a9e...${p.tokenId}`,
        projectAssigned: dest?.id === 'komodo' ? 'Pelestarian Komodo' : 
                         dest?.id === 'bromo' ? 'Restorasi Kaldera TNBTS' :
                         dest?.id === 'raja-ampat' ? 'Terumbu Karang Misool' :
                         dest?.id === 'bunaken' ? 'Mangrove Bunaken' : 'Preservasi Borobudur',
        blockNumber: p.blockNumber || 42890500 + idx,
        isUserPass: true,
        isOnChain: Boolean(p.isOnChain)
      };
    });

    const fixtures = [
      {
        id: 'fix-1',
        timestamp: '4 menit lalu',
        tokenId: 1045,
        destinationName: 'Pulau Padar (Komodo)',
        ticketPrice: 120000,
        conservationAmount: 42000,
        percentage: '35% Alokasi Konservasi',
        txHash: '0x9a8f2c31e45d678b90123456789abcdef0123456789abcdef0123456789abcde',
        projectAssigned: 'Pelestarian Komodo & Patroli Laut',
        blockNumber: 18492025,
        isUserPass: false,
        isOnChain: false
      },
      {
        id: 'fix-2',
        timestamp: '11 menit lalu',
        tokenId: 1044,
        destinationName: 'Bromo Penanjakan',
        ticketPrice: 34000,
        conservationAmount: 11900,
        percentage: '35% Alokasi Konservasi',
        txHash: '0x3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d',
        projectAssigned: 'Restorasi Kaldera & Edelweiss TNBTS',
        blockNumber: 18492023,
        isUserPass: false,
        isOnChain: false
      },
      {
        id: 'fix-3',
        timestamp: '19 menit lalu',
        tokenId: 1040,
        destinationName: 'Raja Ampat Wayag',
        ticketPrice: 300000,
        conservationAmount: 15000,
        percentage: '5% EIP-2981 Resale Royalty',
        txHash: '0x6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f',
        projectAssigned: 'Rehabilitasi Karang Keras Raja Ampat',
        blockNumber: 18492020,
        isUserPass: false,
        isOnChain: false
      },
      {
        id: 'fix-4',
        timestamp: '32 menit lalu',
        tokenId: 1043,
        destinationName: 'Borobudur Sunrise',
        ticketPrice: 50000,
        conservationAmount: 17500,
        percentage: '35% Alokasi Konservasi',
        txHash: '0x5b6c7d8e9f0a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c',
        projectAssigned: 'Preservasi Mikroklimat Batu Borobudur',
        blockNumber: 18492018,
        isUserPass: false,
        isOnChain: false
      }
    ];

    return [...fromPasses, ...fixtures];
  }, [passes, destinations]);

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Real-time Conservation Treasury Header Banner */}
      <div className="rounded-3xl bg-gradient-to-br from-[#10291D] via-[#1B382B] to-[#254F3C] p-6 sm:p-8 text-white shadow-xl relative overflow-hidden border border-emerald-900/40">
        <div className="absolute right-0 top-0 -mt-10 -mr-10 w-96 h-96 rounded-full bg-emerald-400/10 blur-3xl pointer-events-none" />
        <div className="absolute left-1/3 bottom-0 -mb-16 w-64 h-64 rounded-full bg-teal-500/10 blur-2xl pointer-events-none" />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="max-w-3xl space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/20 px-3 py-1 text-xs font-bold text-emerald-300 border border-emerald-400/30">
                <Sparkles className="w-3.5 h-3.5" />
                <span>{IS_CONTRACT_DEPLOYED ? 'On-Chain Conservation Treasury' : 'Simulasi Perbendaharaan Konservasi (Rancangan EIP-2981)'}</span>
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-0.5 text-xs font-mono text-slate-200">
                {IS_CONTRACT_DEPLOYED ? 'EIP-2981 Verified · Polygon Amoy' : 'Mode Simulasi Lokal · Siap Deploy Testnet'}
              </span>
            </div>

            <h2 className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-white">
              Visual Analytics: Alokasi Dana Konservasi Alam
            </h2>
            <p className="text-xs sm:text-sm text-emerald-100/90 leading-relaxed">
              Setiap pembelian tiket wisata di TourPass Nusantara mengalokasikan
              <strong> 35% nominal tiket primer</strong> dan <strong>5% royalti pengalihan sekunder</strong> ke rekening perbendaharaan Balai Konservasi sesuai rancangan smart contract <code>TourPassNFT (EIP-2981)</code>.
              {!IS_CONTRACT_DEPLOYED && ' Pada versi prototype ini, pencatatan dana dan hash transaksi masih berupa simulasi database lokal sebelum deployment testnet Polygon Amoy.'}
            </p>
          </div>

          {/* Treasury Smart Contract Card */}
          <div className="shrink-0">
            <div className="rounded-2xl bg-white/10 backdrop-blur-md border border-white/20 p-4 sm:p-5 text-xs space-y-2 min-w-[280px]">
              <div className="flex items-center justify-between text-emerald-200">
                <span className="text-[10px] uppercase font-bold tracking-wider">
                  {IS_CONTRACT_DEPLOYED ? 'Alamat On-Chain Treasury' : 'Alamat Treasury (Referensi Demo)'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 font-mono font-bold text-sm text-white bg-black/25 px-3 py-2 rounded-xl">
                <span>{SMART_CONTRACT.treasuryAddress.slice(0, 10)}...{SMART_CONTRACT.treasuryAddress.slice(-6)}</span>
                <button
                  type="button"
                  onClick={handleCopyTreasury}
                  className="hover:text-emerald-300 text-slate-300 cursor-pointer transition-colors"
                  title="Salin Alamat Treasury"
                >
                  {copiedAddress ? <CheckCircle2 className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                </button>
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-300 pt-1">
                <span>Jaringan:</span>
                <span className="font-mono text-emerald-300">Polygon Amoy (80002)</span>
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-300">
                <span>Aturan Eksekusi:</span>
                <span className="font-semibold text-white">35% Mint + 5% Royalty</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* KPI Cards: Real-Time Impact Counters */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Total Conservation Funds */}
        <div className="rounded-2xl border border-emerald-100 bg-white p-5 shadow-xs relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Total Dana Terkumpul
            </span>
            <div className="h-8 w-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <Coins className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <span className="font-mono text-2xl sm:text-3xl font-black text-slate-900 block">
              Rp {(totalConservationFund / 1000000).toFixed(1)} Jt
            </span>
            <span className="text-xs font-mono text-emerald-700 mt-1 flex items-center gap-1 font-semibold">
              <TrendingUp className="w-3.5 h-3.5" />
              <span>≈ {(totalConservationFund / 16250).toLocaleString('id-ID', { maximumFractionDigits: 0 })} USDC</span>
            </span>
          </div>
          <span className="text-[10px] text-slate-400 block mt-2 border-t border-slate-100 pt-2">
            Diperbarui per blok terkonfirmasi
          </span>
        </div>

        {/* Card 2: Protected Core Zone Area */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Zona Inti Terdanai
            </span>
            <div className="h-8 w-8 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center">
              <Trees className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <span className="font-mono text-2xl sm:text-3xl font-black text-slate-900 block">
              48,2 Ha
            </span>
            <span className="text-xs text-teal-700 mt-1 flex items-center gap-1 font-semibold">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>5 Kawasan Konservasi Aktif</span>
            </span>
          </div>
          <span className="text-[10px] text-slate-400 block mt-2 border-t border-slate-100 pt-2">
            Termasuk TN Komodo & Bromo
          </span>
        </div>

        {/* Card 3: Ranger Patrol Hours & Dive Sessions */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Jam Patroli Didanai
            </span>
            <div className="h-8 w-8 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <span className="font-mono text-2xl sm:text-3xl font-black text-slate-900 block">
              1.680 Jam
            </span>
            <span className="text-xs text-amber-700 mt-1 flex items-center gap-1 font-semibold">
              <Activity className="w-3.5 h-3.5" />
              <span>Patroli Darat & Selam Monitoring</span>
            </span>
          </div>
          <span className="text-[10px] text-slate-400 block mt-2 border-t border-slate-100 pt-2">
            Insentif ranger & logistik pos terpencil
          </span>
        </div>

        {/* Card 4: Flora & Fauna Flora Restoration Units */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Bibit & Karang Ditanam
            </span>
            <div className="h-8 w-8 rounded-xl bg-purple-50 text-purple-700 flex items-center justify-center">
              <Sprout className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <span className="font-mono text-2xl sm:text-3xl font-black text-slate-900 block">
              11.670 Unit
            </span>
            <span className="text-xs text-purple-700 mt-1 flex items-center gap-1 font-semibold">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Edelweiss, Karang Spider & Mangrove</span>
            </span>
          </div>
          <span className="text-[10px] text-slate-400 block mt-2 border-t border-slate-100 pt-2">
            Target keberhasilan tumbuh 92%
          </span>
        </div>
      </div>

      {/* Main Analytics Row: Flow of Funds Over Time (Area Chart) + Project Distribution (Donut Chart) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Timeline Flow of Funds Area Chart */}
        <div className="lg:col-span-8 rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
              <div>
                <div className="flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-emerald-600 shrink-0" />
                  <h3 className="font-bold text-base text-slate-900">
                    Arus Dana Konservasi ({IS_CONTRACT_DEPLOYED ? 'On-Chain Inflow' : 'Simulasi EIP-2981'})
                  </h3>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Visualisasi aliran dana masuk dari tiket primer (35%) dan royalti sekunder EIP-2981 (5%)
                </p>
              </div>

              {/* Time Range Selector */}
              <div className="flex items-center rounded-xl bg-slate-100 p-1 text-xs">
                {(['24h', '7d', '30d', 'all'] as const).map((range) => (
                  <button
                    key={range}
                    type="button"
                    onClick={() => {
                      sound.tap();
                      setTimeRange(range);
                    }}
                    className={`px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer ${
                      timeRange === range
                        ? 'bg-white text-[#1B382B] shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {range === '24h' ? '24 Jam' : range === '7d' ? '7 Hari' : range === '30d' ? '30 Hari' : 'Semua'}
                  </button>
                ))}
              </div>
            </div>

            {/* Quick Stat Highlights */}
            <div className="grid grid-cols-3 gap-4 py-4 border-b border-slate-100 text-xs">
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Tiket Primer (35%)</span>
                <span className="font-mono font-bold text-slate-900 text-sm mt-0.5 block">
                  Rp {(primaryMintFund / 1000000).toFixed(1)} Jt
                </span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Royalti Sekunder (5%)</span>
                <span className="font-mono font-bold text-amber-700 text-sm mt-0.5 block">
                  Rp {(resaleRoyaltyFund / 1000000).toFixed(1)} Jt
                </span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Tiket Terdistribusi</span>
                <span className="font-mono font-bold text-emerald-800 text-sm mt-0.5 block">
                  {totalTicketsSold.toLocaleString('id-ID')} Tiket
                </span>
              </div>
            </div>
          </div>

          {/* Recharts Area Chart */}
          <div className="w-full h-72 sm:h-80 pt-4">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={timelineData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorCumulative" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10B981" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#10B981" stopOpacity={0.0} />
                  </linearGradient>
                  <linearGradient id="colorPrimary" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#059669" stopOpacity={0.5} />
                    <stop offset="95%" stopColor="#059669" stopOpacity={0.05} />
                  </linearGradient>
                  <linearGradient id="colorRoyalty" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#D97706" stopOpacity={0.6} />
                    <stop offset="95%" stopColor="#D97706" stopOpacity={0.05} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                <XAxis 
                  dataKey="time" 
                  tick={{ fontSize: 11, fill: '#64748B' }} 
                  axisLine={{ stroke: '#CBD5E1' }}
                  tickLine={false}
                />
                <YAxis 
                  tick={{ fontSize: 11, fill: '#64748B' }} 
                  axisLine={{ stroke: '#CBD5E1' }}
                  tickLine={false}
                  tickFormatter={(val) => `Rp ${(val / 1000000).toFixed(0)}Jt`}
                />
                <Tooltip 
                  formatter={(value: any, name: any) => {
                    const num = Number(value);
                    const formatted = `Rp ${num.toLocaleString('id-ID')}`;
                    if (name === 'primaryFund') return [formatted, 'Alokasi Tiket Primer (35%)'];
                    if (name === 'royaltyFund') return [formatted, 'Royalti Sekunder (5%)'];
                    if (name === 'cumulative') return [formatted, IS_CONTRACT_DEPLOYED ? 'Akumulasi Treasury On-Chain' : 'Akumulasi Treasury (Simulasi)'];
                    return [formatted, String(name)];
                  }}
                  labelStyle={{ fontWeight: 'bold', color: '#1B382B' }}
                  contentStyle={{ 
                    backgroundColor: 'rgba(255, 255, 255, 0.95)', 
                    borderRadius: '16px', 
                    boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.1)', 
                    border: '1px solid #E2E8F0',
                    fontSize: '12px'
                  }}
                />
                <Area 
                  type="monotone" 
                  dataKey="cumulative" 
                  stroke="#10B981" 
                  strokeWidth={2.5} 
                  fillOpacity={1} 
                  fill="url(#colorCumulative)" 
                  name="cumulative"
                />
                <Area 
                  type="monotone" 
                  dataKey="primaryFund" 
                  stroke="#059669" 
                  strokeWidth={1.5} 
                  strokeDasharray="4 4"
                  fillOpacity={1} 
                  fill="url(#colorPrimary)" 
                  name="primaryFund"
                />
                <Area 
                  type="monotone" 
                  dataKey="royaltyFund" 
                  stroke="#D97706" 
                  strokeWidth={1.5} 
                  fillOpacity={1} 
                  fill="url(#colorRoyalty)" 
                  name="royaltyFund"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div className="flex flex-wrap items-center justify-between text-xs text-slate-500 pt-3 border-t border-slate-100 gap-2">
            <div className="flex items-center gap-4">
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                <span>{IS_CONTRACT_DEPLOYED ? 'Akumulasi Total On-Chain' : 'Akumulasi Total (Simulasi)'}</span>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-700" />
                <span>Tiket Primer (35%)</span>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-amber-600" />
                <span>Royalti Resale (5%)</span>
              </span>
            </div>
            <span className="text-[11px] font-mono text-slate-400">
              {IS_CONTRACT_DEPLOYED ? 'Synced with Polygon Amoy RPC' : 'Simulasi Lokal · Rancangan EIP-2981'}
            </span>
          </div>
        </div>

        {/* Right Column: Allocation Breakdown by Nature Project (Donut Chart) */}
        <div className="lg:col-span-4 rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="font-bold text-base text-slate-900">
                  Distribusi Program Konservasi
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Pembagian dana multi-sig ke 5 program perlindungan
                </p>
              </div>
              <div className="h-8 w-8 rounded-xl bg-emerald-50 text-emerald-800 flex items-center justify-center">
                <Heart className="w-4 h-4 text-emerald-600" />
              </div>
            </div>

            {/* Recharts Pie Chart */}
            <div className="w-full h-52 sm:h-56 relative flex items-center justify-center my-2">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={projectPieData}
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={85}
                    paddingAngle={4}
                    dataKey="value"
                  >
                    {projectPieData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} stroke="white" strokeWidth={2} />
                    ))}
                  </Pie>
                  <Tooltip 
                    formatter={(val: any) => [`Rp ${Number(val).toLocaleString('id-ID')}`, 'Alokasi']}
                    contentStyle={{ 
                      backgroundColor: 'rgba(255, 255, 255, 0.95)', 
                      borderRadius: '12px', 
                      boxShadow: '0 10px 20px -5px rgba(0, 0, 0, 0.1)', 
                      border: '1px solid #E2E8F0',
                      fontSize: '11px'
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
              {/* Inner Donut Summary */}
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                <span className="text-[10px] text-slate-400 font-bold uppercase">5 Program</span>
                <span className="text-base font-bold font-mono text-[#1B382B]">100%</span>
                <span className="text-[10px] text-emerald-600 font-semibold">Tervalidasi</span>
              </div>
            </div>
          </div>

          {/* Project Legend List */}
          <div className="space-y-2 pt-2 border-t border-slate-100">
            {projectPieData.map((item, idx) => (
              <div 
                key={idx} 
                onClick={() => {
                  sound.tap();
                  setSelectedProjectId(CONSERVATION_PROJECTS[idx].id === selectedProjectId ? 'all' : CONSERVATION_PROJECTS[idx].id);
                }}
                className={`flex items-center justify-between p-2 rounded-xl text-xs cursor-pointer transition-all ${
                  selectedProjectId === CONSERVATION_PROJECTS[idx].id 
                    ? 'bg-slate-100 ring-1 ring-slate-300' 
                    : 'hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="h-3 w-3 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                  <span className="font-semibold text-slate-700 truncate">{item.shortName}</span>
                </div>
                <div className="text-right shrink-0">
                  <span className="font-mono font-bold text-slate-900 block text-[11px]">
                    Rp {(item.value / 1000000).toFixed(1)} Jt
                  </span>
                  <span className="text-[10px] text-slate-400">
                    {((item.value / totalConservationFund) * 100).toFixed(0)}%
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Second Analytics Row: Destination Breakdown BarChart + Smart Contract Pipeline */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Bar Chart by Destination */}
        <div className="lg:col-span-7 rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="font-bold text-base text-slate-900">
                  Realisasi Dana per Balai Taman Nasional
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Perbandingan kontribusi tiket primer (35%) vs royalti secondary market (5%)
                </p>
              </div>
              <div className="h-8 w-8 rounded-xl bg-emerald-50 text-emerald-800 flex items-center justify-center">
                <Mountain className="w-4 h-4 text-emerald-600" />
              </div>
            </div>
          </div>

          {/* Recharts BarChart */}
          <div className="w-full h-64 sm:h-72 pt-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={destinationFundData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                <XAxis 
                  dataKey="shortName" 
                  tick={{ fontSize: 11, fill: '#64748B' }} 
                  axisLine={{ stroke: '#CBD5E1' }}
                  tickLine={false}
                />
                <YAxis 
                  tick={{ fontSize: 11, fill: '#64748B' }} 
                  axisLine={{ stroke: '#CBD5E1' }}
                  tickLine={false}
                  tickFormatter={(val) => `Rp ${(val / 1000000).toFixed(0)}Jt`}
                />
                <Tooltip 
                  formatter={(value: any, name: any) => {
                    const formatted = `Rp ${Number(value).toLocaleString('id-ID')}`;
                    if (name === 'primaryMint') return [formatted, 'Tiket Primer (35%)'];
                    if (name === 'royalty') return [formatted, 'Royalti Resale (5%)'];
                    return [formatted, String(name)];
                  }}
                  contentStyle={{ 
                    backgroundColor: 'rgba(255, 255, 255, 0.95)', 
                    borderRadius: '16px', 
                    boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.1)', 
                    border: '1px solid #E2E8F0',
                    fontSize: '12px'
                  }}
                />
                <Legend 
                  verticalAlign="top" 
                  height={36}
                  formatter={(value) => (value === 'primaryMint' ? 'Alokasi Tiket Primer (35%)' : 'Royalti EIP-2981 (5%)')}
                  wrapperStyle={{ fontSize: '11px' }}
                />
                <Bar dataKey="primaryMint" fill="#059669" radius={[4, 4, 0, 0]} stackId="a" />
                <Bar dataKey="royalty" fill="#D97706" radius={[4, 4, 0, 0]} stackId="a" />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="text-xs text-slate-500 pt-3 border-t border-slate-100 flex items-center justify-between">
            <span>Volume Tertinggi: <strong>TN Komodo (Rp 69,4 Jt)</strong></span>
            <span className="font-mono text-emerald-700">Rata-rata 38,2% dari Nilai Tiket</span>
          </div>
        </div>

        {/* Right Column: On-Chain Fund Flow Pipeline (Sankey-Style Diagram) */}
        <div className="lg:col-span-5 rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="font-bold text-base text-slate-900">
                  Alur Eksekusi Smart Contract
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Bagaimana dana otomatis terbagi tanpa perantara manusia
                </p>
              </div>
              <div className="h-8 w-8 rounded-xl bg-purple-50 text-purple-700 flex items-center justify-center">
                <Layers className="w-4 h-4" />
              </div>
            </div>

            {/* Pipeline Visual Diagram */}
            <div className="space-y-3 mt-4">
              {/* Step 1 */}
              <div className="flex items-start gap-3 p-3 rounded-2xl bg-slate-50 border border-slate-100">
                <div className="h-7 w-7 rounded-full bg-[#1B382B] text-white flex items-center justify-center font-bold text-xs shrink-0 mt-0.5">
                  1
                </div>
                <div className="flex-1 text-xs">
                  <span className="font-bold text-slate-900 block">Pembelian Tiket oleh Wisatawan</span>
                  <span className="text-slate-500 block mt-0.5">
                    Transaksi dipanggil melalui <code>mintPass()</code> atau <code>buySecondary()</code>
                  </span>
                </div>
              </div>

              {/* Step 2 */}
              <div className="flex items-start gap-3 p-3 rounded-2xl bg-emerald-50/70 border border-emerald-100">
                <div className="h-7 w-7 rounded-full bg-emerald-700 text-white flex items-center justify-center font-bold text-xs shrink-0 mt-0.5">
                  2
                </div>
                <div className="flex-1 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-emerald-950">Automated Smart Split (EVM)</span>
                    <span className="font-mono text-[10px] text-emerald-800 font-bold">Solidity Rule</span>
                  </div>
                  <div className="mt-1.5 grid grid-cols-2 gap-2 text-[11px]">
                    <div className="bg-white p-1.5 rounded-lg border border-emerald-200">
                      <span className="text-slate-500 block text-[9px] uppercase font-bold">Operasional Loket</span>
                      <span className="font-mono font-bold text-slate-800">65% Tiket</span>
                    </div>
                    <div className="bg-emerald-100/60 p-1.5 rounded-lg border border-emerald-300">
                      <span className="text-emerald-800 block text-[9px] uppercase font-bold">Dana Konservasi</span>
                      <span className="font-mono font-bold text-emerald-900">35% + 5% Royalty</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Step 3 */}
              <div className="flex items-start gap-3 p-3 rounded-2xl bg-slate-50 border border-slate-100">
                <div className="h-7 w-7 rounded-full bg-slate-700 text-white flex items-center justify-center font-bold text-xs shrink-0 mt-0.5">
                  3
                </div>
                <div className="flex-1 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900">
                      {IS_CONTRACT_DEPLOYED ? 'On-Chain Multi-Sig Treasury' : 'Simulasi Multi-Sig Treasury'}
                    </span>
                    <span className="font-mono text-[10px] text-slate-500">0x3D92...1234</span>
                  </div>
                  <span className="text-slate-500 block mt-0.5">
                    Dana langsung masuk ke dompet balai konservasi tanpa komisi gateway gelap
                  </span>
                </div>
              </div>

              {/* Step 4 */}
              <div className="flex items-start gap-3 p-3 rounded-2xl bg-teal-50/60 border border-teal-100">
                <div className="h-7 w-7 rounded-full bg-teal-700 text-white flex items-center justify-center font-bold text-xs shrink-0 mt-0.5">
                  4
                </div>
                <div className="flex-1 text-xs">
                  <span className="font-bold text-teal-950 block">Realisasi Lapangan & Bukti Impak</span>
                  <span className="text-slate-600 block mt-0.5">
                    Ranger, patroli perahu, bibit tanaman kaldera, serta sensor satwa liar IoT
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 text-[11px] text-slate-400 flex items-center justify-between">
            <span>Audit: OpenZeppelin ERC-2981</span>
            <span className="text-emerald-700 font-semibold flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Imutabel & Terverifikasi</span>
            </span>
          </div>
        </div>
      </div>

      {/* Projects Impact Showcase with Progress Bars */}
      <div className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div>
            <h3 className="font-bold text-base text-slate-900">
              Detail Proyek Konservasi Alam & Indikator Dampak Terukur
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Transparansi pemanfaatan dana untuk pelestarian keanekaragaman hayati nusantara
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => { sound.tap(); setSelectedProjectId('all'); }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                selectedProjectId === 'all'
                  ? 'bg-[#1B382B] text-white shadow-2xs'
                  : 'bg-slate-100 text-slate-600 hover:text-slate-900'
              }`}
            >
              Semua Proyek ({CONSERVATION_PROJECTS.length})
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {displayedProjects.map((proj) => {
            const percent = Math.min(100, Math.round((proj.allocatedAmount / proj.targetAmount) * 100));
            return (
              <div 
                key={proj.id}
                className="rounded-2xl border border-slate-200 p-4 bg-slate-50/40 hover:bg-white hover:border-emerald-300 hover:shadow-md transition-all space-y-3 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span 
                      className="px-2.5 py-0.5 rounded-full text-[10px] font-bold"
                      style={{ backgroundColor: `${proj.color}15`, color: proj.color }}
                    >
                      {proj.category}
                    </span>
                    <span className="font-mono text-xs font-bold text-slate-900">
                      {percent}% Tercapai
                    </span>
                  </div>

                  <h4 className="font-bold text-sm text-slate-900 mt-2 line-clamp-1">
                    {proj.name}
                  </h4>
                  <span className="text-xs text-slate-500 block mt-0.5">
                    {proj.nationalPark}
                  </span>

                  {/* Progress Bar */}
                  <div className="mt-3 space-y-1">
                    <div className="flex justify-between text-[11px] font-mono">
                      <span className="text-slate-500">Teralokasi:</span>
                      <span className="font-bold text-slate-900">
                        Rp {proj.allocatedAmount.toLocaleString('id-ID')}
                      </span>
                    </div>
                    <div className="h-2 w-full bg-slate-200 rounded-full overflow-hidden">
                      <div 
                        className="h-full rounded-full transition-all duration-500"
                        style={{ width: `${percent}%`, backgroundColor: proj.color }}
                      />
                    </div>
                    <div className="flex justify-between text-[10px] text-slate-400">
                      <span>Target: Rp {proj.targetAmount.toLocaleString('id-ID')}</span>
                      <span>Sisa: Rp {(proj.targetAmount - proj.allocatedAmount).toLocaleString('id-ID')}</span>
                    </div>
                  </div>

                  {/* Impact Metrics */}
                  <div className="mt-3 pt-3 border-t border-slate-200/80 space-y-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                      Indikator Dampak Terverifikasi:
                    </span>
                    {proj.impactMetrics.map((met, i) => (
                      <div key={i} className="flex justify-between items-center text-xs">
                        <span className="text-slate-600">{met.label}</span>
                        <span className="font-bold text-slate-900 font-mono text-[11px] bg-white px-2 py-0.5 rounded-md border border-slate-200">
                          {met.value}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-200/80 text-[10px] text-slate-500 flex items-center justify-between">
                  <span className="truncate max-w-[180px]">Penerima: {proj.beneficiaries}</span>
                  <span className="font-mono text-emerald-700">
                    {IS_CONTRACT_DEPLOYED ? 'On-Chain' : 'Simulasi EIP-2981'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Real-Time Flow: Live Ticket Inflow Ledger Table */}
      <div className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div>
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-emerald-600 shrink-0" />
              <h3 className="font-bold text-base text-slate-900">
                Log Transaksi Penyaluran Dana Konservasi
              </h3>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Aliran dana masuk dari setiap tiket yang dicetak oleh pengunjung website
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-800 px-2.5 py-1 rounded-full font-bold">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Tiket Anda Otomatis Masuk ke Sini</span>
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 text-[10px] uppercase font-bold text-slate-400">
                <th className="py-2.5 px-3">Token & Waktu</th>
                <th className="py-2.5 px-3">Destinasi</th>
                <th className="py-2.5 px-3">Harga Tiket</th>
                <th className="py-2.5 px-3">Dana Konservasi</th>
                <th className="py-2.5 px-3">Proyek Penerima</th>
                <th className="py-2.5 px-3">Tx Hash & Blok</th>
                <th className="py-2.5 px-3 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {liveInflows.map((flow) => (
                <tr 
                  key={flow.id} 
                  className={`hover:bg-slate-50/80 transition-colors ${
                    flow.isUserPass ? 'bg-emerald-50/40 font-medium' : ''
                  }`}
                >
                  <td className="py-3 px-3">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono font-bold text-slate-900">
                        #{flow.tokenId}
                      </span>
                      {flow.isUserPass && (
                        <span className="bg-emerald-100 text-emerald-800 text-[9px] font-bold px-1.5 py-0.5 rounded">
                          Tiket Anda
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] text-slate-400 block mt-0.5">{flow.timestamp}</span>
                  </td>
                  <td className="py-3 px-3 text-slate-800 font-semibold">
                    {flow.destinationName}
                  </td>
                  <td className="py-3 px-3 font-mono text-slate-600">
                    Rp {flow.ticketPrice.toLocaleString('id-ID')}
                  </td>
                  <td className="py-3 px-3">
                    <span className="font-mono font-bold text-emerald-700 block">
                      + Rp {flow.conservationAmount.toLocaleString('id-ID')}
                    </span>
                    <span className="text-[10px] text-slate-400 block">
                      {flow.percentage}
                    </span>
                  </td>
                  <td className="py-3 px-3 text-slate-700">
                    <span className="inline-block max-w-[160px] truncate">
                      {flow.projectAssigned}
                    </span>
                  </td>
                  <td className="py-3 px-3">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-[11px] text-slate-500">
                        {flow.txHash.slice(0, 8)}...{flow.txHash.slice(-6)}
                      </span>
                      {flow.isOnChain && (
                        <a
                          href={`${SMART_CONTRACT.explorerBaseUrl}/tx/${flow.txHash}`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-slate-400 hover:text-emerald-700 cursor-pointer"
                          title="Lihat di PolygonScan"
                        >
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                    <span className="text-[10px] font-mono text-slate-400 block">
                      Blok #{flow.blockNumber}
                    </span>
                  </td>
                  <td className="py-3 px-3 text-right">
                    {flow.isOnChain ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                        <CheckCircle2 className="w-3 h-3" />
                        <span>On-Chain</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                        <Clock className="w-3 h-3" />
                        <span>Simulasi</span>
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-600 gap-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>
              {IS_CONTRACT_DEPLOYED
                ? 'Mutasi perbendaharaan tercatat pada smart contract TourPassNFT (EIP-2981) di Polygon Amoy.'
                : 'Mutasi pada prototype ini dicatat di log simulasi lokal (SQLite) mengikuti skema TourPassNFT (EIP-2981); transaksi demo tidak muncul di PolygonScan Amoy.'}
            </span>
          </div>
          {IS_CONTRACT_DEPLOYED ? (
            <a
              href={`${SMART_CONTRACT.explorerBaseUrl}/address/${DEPLOYED_CONTRACT_ADDRESS}`}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-1 text-emerald-800 font-bold hover:underline shrink-0"
            >
              <span>Verifikasi Kontrak di Explorer</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </a>
          ) : (
            <span className="text-[11px] font-mono text-amber-800 font-semibold shrink-0">
              Status: Simulasi Lokal (Non-Testnet)
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
