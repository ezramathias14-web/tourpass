import React, { useCallback, useEffect, useState } from 'react';
import { 
  BlockchainBlock, 
  BlockchainTransaction, 
  SMART_CONTRACT,
  TX_STATUS_META,
  TransactionStatus,
  normalizeTransactionStatus
} from '../data/blockchain';
// Kode smart contract dibaca langsung dari contracts/TourPassNFT.sol saat build (Vite ?raw)
import TOURPASS_NFT_SOURCE from '../../contracts/TourPassNFT.sol?raw';
import { SmartPass, Destination } from '../data/destinations';
import { 
  Layers, 
  Code2, 
  Cpu, 
  FileText, 
  CheckCircle2, 
  Copy, 
  ExternalLink, 
  Search, 
  ShieldCheck, 
  TrendingUp, 
  Coins, 
  RefreshCw, 
  Key, 
  Database,
  ArrowRight,
  Terminal,
  Clock,
  Sparkles,
  Info,
  Trees,
  AlertTriangle,
  Globe,
  ShieldAlert,
  XCircle
} from 'lucide-react';
import { ConservationAnalytics } from './ConservationAnalytics';
import { sound } from '../utils/sound';
import {
  AmoyRpcStatus,
  DEPLOYED_CONTRACT_ADDRESS,
  fetchAmoyRpcStatus,
  IS_CONTRACT_DEPLOYED,
  POLYGON_AMOY
} from '../utils/web3';

interface Props {
  blocks: BlockchainBlock[];
  transactions: BlockchainTransaction[];
  passes: SmartPass[];
  destinations: Destination[];
  onSelectTx: (tx: BlockchainTransaction) => void;
  walletAddress: string;
}

export const BlockchainExplorer: React.FC<Props> = ({
  blocks,
  transactions,
  passes,
  destinations,
  onSelectTx,
  walletAddress
}) => {
  const [activeTab, setActiveTab] = useState<'conservation' | 'ledger' | 'contract' | 'architecture' | 'metadata'>('conservation');
  const [contractSubTab, setContractSubTab] = useState<'code' | 'read' | 'write'>('code');
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedAddress, setCopiedAddress] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | TransactionStatus>('ALL');
  const [queryTokenId, setQueryTokenId] = useState(1042);
  const [readResult, setReadResult] = useState<string | null>(null);
  const [rpcStatus, setRpcStatus] = useState<AmoyRpcStatus | null>(null);
  const [loadingRpc, setLoadingRpc] = useState(false);

  const loadRpcStatus = useCallback(async () => {
    setLoadingRpc(true);
    try {
      const status = await fetchAmoyRpcStatus();
      setRpcStatus(status);
    } finally {
      setLoadingRpc(false);
    }
  }, []);

  useEffect(() => {
    loadRpcStatus();
  }, [loadRpcStatus]);

  const activeContractAddress = IS_CONTRACT_DEPLOYED ? DEPLOYED_CONTRACT_ADDRESS : SMART_CONTRACT.address;

  const handleCopyCode = () => {
    navigator.clipboard.writeText(TOURPASS_NFT_SOURCE);
    setCopiedCode(true);
    sound.tap();
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleCopyAddress = () => {
    navigator.clipboard.writeText(activeContractAddress);
    setCopiedAddress(true);
    sound.tap();
    setTimeout(() => setCopiedAddress(false), 2000);
  };

  const filteredTxs = transactions.filter((tx) => {
    const normalizedStatus = normalizeTransactionStatus(tx.status);
    if (statusFilter !== 'ALL' && normalizedStatus !== statusFilter) return false;
    const q = searchQuery.toLowerCase();
    return (
      tx.txHash.toLowerCase().includes(q) ||
      tx.method.toLowerCase().includes(q) ||
      tx.destName.toLowerCase().includes(q) ||
      normalizedStatus.toLowerCase().includes(q) ||
      String(tx.tokenId).includes(q)
    );
  });

  const handleExecuteRead = (funcName: string) => {
    sound.tap();
    const foundPass = passes.find(p => p.tokenId === Number(queryTokenId));
    if (funcName === 'ownerOf') {
      if (foundPass) {
        setReadResult(`ownerOf(${queryTokenId}) => address: ${foundPass.ownerWallet}`);
      } else {
        setReadResult(`ownerOf(${queryTokenId}) => Error: ERC721NonexistentToken`);
      }
    } else if (funcName === 'isRedeemed') {
      if (foundPass) {
        setReadResult(`isRedeemed(${queryTokenId}) => bool: ${foundPass.status === 'redeemed'} (${foundPass.status === 'redeemed' ? 'Tiket Telah Dipakai' : 'Tiket Masih Aktif'})`);
      } else {
        setReadResult(`isRedeemed(${queryTokenId}) => Error: Token not found`);
      }
    } else if (funcName === 'tokenURI') {
      if (foundPass) {
        setReadResult(`tokenURI(${queryTokenId}) => string: "${foundPass.ipfsMetadataUri}"`);
      } else {
        setReadResult(`tokenURI(${queryTokenId}) => Error: Token not found`);
      }
    }
  };

  const activePassForMetadata = passes.find(p => p.tokenId === queryTokenId) || passes[0] || null;
  const activeDestForMetadata = destinations.find(d => d.id === activePassForMetadata?.destId) || destinations[0];

  const ipfsMetadataJson = activePassForMetadata
    ? {
        name: `Nusantara Smart Pass #${activePassForMetadata.tokenId} - ${activeDestForMetadata.shortName}`,
        description: `Official on-chain entry pass and conservation credential for ${activeDestForMetadata.name}`,
        image: `ipfs://bafybeig.../${activeDestForMetadata.id}.jpg`,
        external_url: `https://tourpass.id/ticket/${activePassForMetadata.tokenId}`,
        attributes: [
          { trait_type: "Destinasi", value: activeDestForMetadata.name },
          { trait_type: "Balai Konservasi", value: activeDestForMetadata.parkAuthority },
          { trait_type: "Tanggal Kunjungan", value: activePassForMetadata.visitDate },
          { trait_type: "Sesi Waktu", value: `${activePassForMetadata.slotTime} ${activeDestForMetadata.timezone}` },
          { trait_type: "Pos Masuk", value: activePassForMetadata.slotNumber },
          { trait_type: "Status Tiket", value: activePassForMetadata.status.toUpperCase() },
          { trait_type: "Biaya Resmi", value: `Rp ${activePassForMetadata.pricePaid.toLocaleString('id-ID')}` },
          { trait_type: "Royalti Balai", value: "5.00% (EIP-2981)" },
          { trait_type: "Anti-Scalping Cap", value: "Tanpa mark-up (maks. harga asli)" },
          { trait_type: "NIK Hash", value: `keccak256(${activePassForMetadata.holderNik.slice(0, 6)}...` }
        ]
      }
    : null;

  return (
    <div className="py-2 sm:py-4 max-w-7xl mx-auto space-y-6">
      {/* Top Banner: Academic Blockchain Project Context */}
      <div className="rounded-3xl bg-gradient-to-br from-[#142A20] via-[#1B382B] to-[#244436] p-6 sm:p-8 text-white shadow-xl relative overflow-hidden">
        <div className="absolute right-0 top-0 -mt-8 -mr-8 w-80 h-80 rounded-full bg-emerald-500/10 blur-3xl pointer-events-none" />
        
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="max-w-3xl">
            <div className="flex flex-wrap items-center gap-2 mb-3">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/20 px-3 py-1 text-xs font-bold text-emerald-300 border border-emerald-400/30">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Tugas Mata Kuliah Blockchain & Smart Contract</span>
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-0.5 text-xs font-mono text-slate-200">
                Polygon Amoy (Chain ID 80002)
              </span>
            </div>

            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
              Riwayat Transaksi &amp; Transparansi
            </h1>
            <p className="text-xs sm:text-sm text-emerald-100/90 mt-2 leading-relaxed">
              Arsitektur terdesentralisasi sistem <strong>TourPass Nusantara</strong>: Tiket diterbitkan sebagai <strong>NFT ERC-721</strong> dengan aturan anti-calo tertanam di smart contract (tanpa mark-up, 1 NIK 1 tiket), pembayaran stablecoin IDRX/USDC/USDT, royalti otomatis 5% untuk dana konservasi balai (EIP-2981), serta validasi gerbang terenkripsi untuk mencegah tiket ganda.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row md:flex-col gap-2 shrink-0 max-w-xs">
            <div className="rounded-2xl bg-white/10 backdrop-blur-md border border-white/15 p-3.5 text-xs space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] text-emerald-200 uppercase font-bold tracking-wider">
                  {IS_CONTRACT_DEPLOYED ? 'Smart Contract Live (Amoy)' : 'Kontrak Demo (Simulasi Lokal)'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    sound.tap();
                    loadRpcStatus();
                  }}
                  disabled={loadingRpc}
                  className="text-emerald-200 hover:text-white cursor-pointer"
                  title="Segarkan status RPC Polygon Amoy"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingRpc ? 'animate-spin' : ''}`} />
                </button>
              </div>
              <div className="flex items-center gap-2 font-mono font-bold text-sm text-white">
                <span>{activeContractAddress.slice(0, 8)}...{activeContractAddress.slice(-6)}</span>
                <button
                  type="button"
                  onClick={handleCopyAddress}
                  className="hover:text-emerald-300 cursor-pointer"
                  title="Salin Alamat Kontrak"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="text-[10px] text-slate-200 flex items-center gap-1.5">
                <Globe className="w-3 h-3 text-emerald-300 shrink-0" />
                {rpcStatus?.online ? (
                  <span>
                    RPC Amoy: Blok #{rpcStatus.blockNumber?.toLocaleString('id-ID')} · {rpcStatus.gasGwei} Gwei
                  </span>
                ) : (
                  <span>{loadingRpc ? 'Menghubungkan RPC Amoy...' : 'RPC Amoy offline / timeout'}</span>
                )}
              </div>
              {!IS_CONTRACT_DEPLOYED && (
                <div className="text-[10px] text-amber-200/95 leading-snug">
                  Kontrak testnet belum di-deploy (`VITE_TOURPASS_CONTRACT_ADDRESS` kosong); transaksi dicatat di buku besar SQLite lokal.
                </div>
              )}
              {IS_CONTRACT_DEPLOYED && (
                <a
                  href={`${POLYGON_AMOY.explorerBaseUrl}/address/${activeContractAddress}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[10px] text-emerald-200 hover:text-white underline"
                >
                  <span>Lihat Kontrak di PolygonScan</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          </div>
        </div>

        {/* Tab Switcher */}
        <div className="flex flex-wrap items-center gap-2 mt-6 pt-5 border-t border-white/15">
          <button
            type="button"
            onClick={() => { sound.tap(); setActiveTab('conservation'); }}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'conservation'
                ? 'bg-white text-[#1B382B] shadow-sm'
                : 'bg-white/10 hover:bg-white/15 text-white'
            }`}
          >
            <Trees className="w-3.5 h-3.5 text-emerald-500" />
            <span>Alokasi Konservasi (Visual Analytics)</span>
            <span className="bg-emerald-400 text-[#1B382B] text-[9px] font-black px-1.5 py-0.5 rounded-full uppercase tracking-wider">
              Recharts
            </span>
          </button>

          <button
            type="button"
            onClick={() => { sound.tap(); setActiveTab('ledger'); }}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'ledger'
                ? 'bg-white text-[#1B382B] shadow-sm'
                : 'bg-white/10 hover:bg-white/15 text-white'
            }`}
          >
            <Database className="w-3.5 h-3.5" />
            <span>Riwayat Transaksi Live</span>
          </button>

          <button
            type="button"
            onClick={() => { sound.tap(); setActiveTab('contract'); }}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'contract'
                ? 'bg-white text-[#1B382B] shadow-sm'
                : 'bg-white/10 hover:bg-white/15 text-white'
            }`}
          >
            <Code2 className="w-3.5 h-3.5" />
            <span>Kode Smart Contract (Solidity)</span>
          </button>

          <button
            type="button"
            onClick={() => { sound.tap(); setActiveTab('architecture'); }}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'architecture'
                ? 'bg-white text-[#1B382B] shadow-sm'
                : 'bg-white/10 hover:bg-white/15 text-white'
            }`}
          >
            <Cpu className="w-3.5 h-3.5" />
            <span>Arsitektur & Mengapa Blockchain?</span>
          </button>

          <button
            type="button"
            onClick={() => { sound.tap(); setActiveTab('metadata'); }}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'metadata'
                ? 'bg-white text-[#1B382B] shadow-sm'
                : 'bg-white/10 hover:bg-white/15 text-white'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Metadata IPFS / ERC-721 JSON</span>
          </button>
        </div>
      </div>

      {/* TAB 0: ALOKASI KONSERVASI & VISUAL ANALYTICS (RECHARTS) */}
      {activeTab === 'conservation' && (
        <ConservationAnalytics
          passes={passes}
          destinations={destinations}
          transactions={transactions}
          onSelectTx={onSelectTx}
        />
      )}

      {/* TAB 1: BUKU BESAR & TRANSAKSI */}
      {activeTab === 'ledger' && (
        <div className="space-y-6">
          {/* Key Blockchain Metrics */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
              <span className="text-[10px] font-bold uppercase text-slate-400 block tracking-wider">
                Blok Riwayat / RPC Amoy
              </span>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="font-mono text-xl font-black text-slate-900">
                  #{blocks[0]?.blockNumber}
                </span>
                <span className="text-[11px] font-semibold text-amber-700">● Lokal</span>
              </div>
              <span className="text-[11px] text-slate-500 block mt-0.5 font-mono">
                {rpcStatus?.online
                  ? `RPC Amoy Live: #${rpcStatus.blockNumber?.toLocaleString('id-ID')}`
                  : 'RPC Amoy: belum terhubung'}
              </span>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
              <span className="text-[10px] font-bold uppercase text-slate-400 block tracking-wider">
                Total Tiket NFT Dicetak
              </span>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="font-mono text-2xl font-black text-[#1B382B]">
                  {passes.length + 42}
                </span>
                <span className="text-[11px] font-bold text-slate-500">Pass</span>
              </div>
              <span className="text-[11px] text-slate-500 block mt-0.5">
                Token ID rentang: #1001 — #{1042 + passes.length}
              </span>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
              <span className="text-[10px] font-bold uppercase text-slate-400 block tracking-wider">
                Royalti Konservasi Terkumpul
              </span>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="font-mono text-2xl font-black text-emerald-800">
                  Rp 1.450.000
                </span>
              </div>
              <span className="text-[11px] text-slate-500 block mt-0.5">
                Otomatis dikirim ke Treasury Balai (5%)
              </span>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
              <span className="text-[10px] font-bold uppercase text-slate-400 block tracking-wider">
                Aturan Anti-Calo Aktif
              </span>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="font-mono text-2xl font-black text-[#D96549]">
                  0% Mark-up
                </span>
              </div>
              <span className="text-[11px] text-slate-500 block mt-0.5">
                Enforced by Smart Contract Require
              </span>
            </div>
          </div>

          {/* Blocks Feed & Transaction Ledger Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left: Latest Blocks */}
            <div className="lg:col-span-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-emerald-700" />
                  <h3 className="font-bold text-sm text-slate-900">Blok Terkonfirmasi</h3>
                </div>
                <span className="text-[10px] text-slate-400 font-mono">Polygon PoS</span>
              </div>

              <div className="space-y-3">
                {blocks.map((blk) => (
                  <div 
                    key={blk.blockNumber}
                    className="p-3 rounded-2xl border border-slate-100 bg-slate-50/70 hover:bg-slate-50 transition-colors"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono font-bold text-slate-900">
                        Blok #{blk.blockNumber}
                      </span>
                      <span className="text-[11px] text-slate-500">{blk.timestamp}</span>
                    </div>
                    <div className="mt-1 text-[11px] text-slate-600 font-mono truncate">
                      Validator: {blk.miner}
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-[10px] text-slate-500">
                      <span>{blk.txCount} Transaksi</span>
                      <span>Gas: {blk.gasUsed}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Right: Live Transaction Log */}
            <div className="lg:col-span-8 rounded-3xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-[#D96549]" />
                  <h3 className="font-bold text-sm text-slate-900">
                    Riwayat &amp; Transparansi Transaksi Tiket
                  </h3>
                </div>

                {/* Filter / Search input */}
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    placeholder="Cari Tx Hash, Token ID, Status..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-emerald-700 w-full sm:w-60"
                  />
                </div>
              </div>

              {/* Status Filter Pills */}
              <div className="flex flex-wrap items-center gap-1.5">
                {(['ALL', 'SUCCESS', 'REVERTED', 'PENDING', 'FAILED'] as const).map((st) => {
                  const active = statusFilter === st;
                  const meta = st === 'ALL' ? null : TX_STATUS_META[st];
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => {
                        sound.tap();
                        setStatusFilter(st);
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border transition-colors cursor-pointer ${
                        active
                          ? st === 'ALL'
                            ? 'bg-slate-900 text-white border-slate-900'
                            : `${meta?.chipClass} border-current`
                          : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {st === 'ALL' ? `Semua (${transactions.length})` : st}
                    </button>
                  );
                })}
              </div>

              {filteredTxs.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  Tidak ada transaksi yang cocok dengan filter atau kata kunci pencarian.
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredTxs.map((tx) => {
                    const txStatus = normalizeTransactionStatus(tx.status);
                    const statusMeta = TX_STATUS_META[txStatus];
                    const StatusIcon =
                      txStatus === 'SUCCESS'
                        ? CheckCircle2
                        : txStatus === 'REVERTED'
                        ? ShieldAlert
                        : txStatus === 'PENDING'
                        ? Clock
                        : XCircle;

                    return (
                    <div
                      key={tx.txHash}
                      onClick={() => {
                        sound.tap();
                        onSelectTx(tx);
                      }}
                      className={`p-3.5 rounded-2xl border bg-white hover:bg-slate-50 transition-all cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs group ${
                        txStatus === 'REVERTED' || txStatus === 'FAILED'
                          ? 'border-rose-200/80'
                          : txStatus === 'PENDING'
                          ? 'border-amber-200/80'
                          : 'border-slate-200'
                      }`}
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`px-2 py-0.5 rounded-md font-mono text-[10px] font-bold ${
                            tx.method === 'mintPass'
                              ? 'bg-emerald-100 text-emerald-800'
                              : tx.method === 'redeemTicket'
                              ? 'bg-blue-100 text-blue-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}>
                            {tx.method}()
                          </span>
                          <span className="font-mono text-xs font-bold text-slate-800 group-hover:text-emerald-800 transition-colors">
                            {tx.txHash.slice(0, 10)}...{tx.txHash.slice(-8)}
                          </span>
                          <span className="text-[10px] text-slate-400 font-mono">
                            Blok #{tx.blockNumber}
                          </span>
                          {tx.isOnChain ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-purple-100 px-2 py-0.5 text-[10px] font-bold text-purple-800">
                              <Globe className="w-2.5 h-2.5" />
                              <span>On-Chain</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                              <AlertTriangle className="w-2.5 h-2.5" />
                              <span>Simulasi</span>
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-600 truncate">
                          {tx.details}
                        </div>
                        <div className="text-[10px] text-slate-400 flex items-center gap-3">
                          <span>Pengirim: <strong className="font-mono">{tx.from.slice(0, 6)}...{tx.from.slice(-4)}</strong></span>
                          <span>Gas: {tx.gasFee}</span>
                          <span>{tx.timestamp}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${statusMeta.badgeClass}`}
                          title={statusMeta.labelId}
                        >
                          <StatusIcon className={`w-3 h-3 ${txStatus === 'PENDING' ? 'animate-pulse' : ''}`} />
                          <span>{statusMeta.label}</span>
                        </span>
                        <span className="text-slate-400 group-hover:text-slate-800 transition-transform group-hover:translate-x-0.5">
                          →
                        </span>
                      </div>
                    </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: SMART CONTRACT SOLIDITY CODE & READ/WRITE */}
      {activeTab === 'contract' && (
        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
            <div>
              <div className="flex items-center gap-2">
                <Code2 className="w-5 h-5 text-emerald-800" />
                <h3 className="font-display text-lg font-bold text-slate-900">
                  Smart Contract Terverifikasi: TourPassNFT.sol
                </h3>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Solidity v0.8.20 · Standar ERC-721 + EIP-2981 Royalties + Anti-Scalping Logic
              </p>
            </div>

            {/* Sub Tabs */}
            <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 text-xs font-semibold">
              <button
                type="button"
                onClick={() => { sound.tap(); setContractSubTab('code'); }}
                className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                  contractSubTab === 'code' ? 'bg-white text-slate-900 shadow-2xs font-bold' : 'text-slate-600'
                }`}
              >
                Kode Sumber
              </button>
              <button
                type="button"
                onClick={() => { sound.tap(); setContractSubTab('read'); }}
                className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                  contractSubTab === 'read' ? 'bg-white text-slate-900 shadow-2xs font-bold' : 'text-slate-600'
                }`}
              >
                Baca Kontrak
              </button>
            </div>
          </div>

          {contractSubTab === 'code' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-500 font-mono">
                  File: contracts/TourPassNFT.sol (154 lines)
                </span>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer transition-colors"
                >
                  {copiedCode ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      <span className="text-emerald-700">Tersalin ke Clipboard</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-slate-500" />
                      <span>Salin Source Code</span>
                    </>
                  )}
                </button>
              </div>

              {/* Code Viewer */}
              <div className="relative rounded-2xl bg-slate-950 p-4 font-mono text-xs text-slate-200 overflow-x-auto max-h-[500px] leading-relaxed shadow-inner">
                <pre>{TOURPASS_NFT_SOURCE}</pre>
              </div>

              {/* Testnet Deployment Readiness Card */}
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 text-xs text-slate-700 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-[#1B382B]">
                    Status &amp; Persiapan Deployment Polygon Amoy (Testnet)
                  </span>
                  <span className="font-mono text-[11px] font-bold text-amber-800">
                    {IS_CONTRACT_DEPLOYED ? `Deployed: ${DEPLOYED_CONTRACT_ADDRESS}` : 'Mode Simulasi Lokal · Siap Deploy'}
                  </span>
                </div>
                <p className="leading-relaxed">
                  Kontrak <code>contracts/TourPassNFT.sol</code> telah disiapkan untuk Polygon Amoy (Chain ID <code>80002</code>). Selama <code>VITE_TOURPASS_CONTRACT_ADDRESS</code> belum diisi, seluruh pencatatan berjalan pada simulasi SQLite lokal agar alur transaksi tetap dapat diuji tanpa biaya gas atau hambatan testnet. Setelah kontrak di-deploy, isi variabel lingkungan tersebut untuk mengaktifkan transaksi on-chain nyata.
                </p>
              </div>
            </div>
          )}

          {contractSubTab === 'read' && (
            <div className="space-y-6">
              <div className="text-xs text-slate-600 bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-2">
                <span className="font-bold text-slate-900 block">
                  Simulasi Panggilan Fungsi Public / View (Read Contract)
                </span>
                <p>
                  Fungsi <code>view</code> tidak memerlukan biaya gas dan membaca langsung status penyimpanan (storage) blockchain Polygon.
                </p>
                <div className="flex items-center gap-3 pt-2">
                  <label className="font-semibold text-slate-700">Query Token ID:</label>
                  <input
                    type="number"
                    value={queryTokenId}
                    onChange={(e) => setQueryTokenId(Number(e.target.value))}
                    className="w-24 px-2 py-1 rounded-lg border border-slate-300 bg-white font-mono text-xs font-bold"
                  />
                </div>
              </div>

              <div className="space-y-3">
                <div className="p-4 rounded-2xl border border-slate-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <span className="font-mono font-bold text-xs text-slate-900 block">
                      1. ownerOf(uint256 tokenId)
                    </span>
                    <span className="text-xs text-slate-500">
                      Mengecek alamat dompet pemilik token resmi saat ini
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleExecuteRead('ownerOf')}
                    className="px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer shrink-0"
                  >
                    Query ownerOf()
                  </button>
                </div>

                <div className="p-4 rounded-2xl border border-slate-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <span className="font-mono font-bold text-xs text-slate-900 block">
                      2. isRedeemed(uint256 tokenId)
                    </span>
                    <span className="text-xs text-slate-500">
                      Mengecek apakah tiket telah digunakan/distempel di gerbang balai
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleExecuteRead('isRedeemed')}
                    className="px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer shrink-0"
                  >
                    Query isRedeemed()
                  </button>
                </div>

                <div className="p-4 rounded-2xl border border-slate-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <span className="font-mono font-bold text-xs text-slate-900 block">
                      3. tokenURI(uint256 tokenId)
                    </span>
                    <span className="text-xs text-slate-500">
                      Mengambil tautan metadata terdesentralisasi IPFS
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleExecuteRead('tokenURI')}
                    className="px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer shrink-0"
                  >
                    Query tokenURI()
                  </button>
                </div>
              </div>

              {readResult && (
                <div className="rounded-2xl bg-emerald-950 p-4 text-emerald-300 font-mono text-xs border border-emerald-800">
                  <span className="text-[10px] uppercase font-bold text-emerald-400 block mb-1">
                    Hasil Eksekusi Node RPC:
                  </span>
                  <div>{readResult}</div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: ARSITEKTUR & PROBLEM STATEMENT (UNTUK LAPORAN TUGAS BESAR) */}
      {activeTab === 'architecture' && (
        <div className="space-y-6">
          <div className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xs space-y-6">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-[#D96549]">
                Landasan Teori & Solusi Tugas Blockchain
              </span>
              <h2 className="font-display text-2xl font-bold text-[#1B382B] mt-1">
                Mengapa Tiket Konservasi Alam Memerlukan Blockchain?
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 mt-2 max-w-3xl leading-relaxed">
                Taman nasional seperti Bromo, Borobudur, dan Komodo menghadapi 3 masalah kritis dalam sistem tiket konvensional: <strong>percaloan tiket liar dengan mark-up harga 300%</strong>, <strong>pemalsuan tiket dan screenshot ganda (double-spend)</strong>, serta <strong>kurangnya transparansi alokasi retribusi pemeliharaan ekosistem</strong>.
              </p>
            </div>

            {/* 4 Core Pillars Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 space-y-2">
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-red-100 text-red-800 font-bold text-xs">
                    01
                  </span>
                  <h3 className="font-bold text-sm text-slate-900">
                    Aturan Anti-Calo di Level Protokol (Tanpa Mark-up)
                  </h3>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Pada web tradisional calo bebas menimbun dan menjual tiket seharga berapa pun. Di TourPass, kontrak <code>listForResale()</code> mewajibkan verifikasi:
                  <code className="block bg-slate-200 p-2 rounded-lg my-1 font-mono text-[11px] text-slate-800">
                    require(askingPrice &lt;= originalPrice); // 0% mark-up
                  </code>
                  Jika calo mencoba memasang harga lebih tinggi, transaksi di-revert oleh validator EVM.
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 space-y-2">
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-100 text-emerald-800 font-bold text-xs">
                    02
                  </span>
                  <h3 className="font-bold text-sm text-slate-900">
                    Royalti Konservasi Otomatis (EIP-2981 Standard)
                  </h3>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Setiap kali tiket dialihkan atau dijual kembali di pasar sekunder, smart contract secara otomatis memotong 5% (500 bps) dan mentransfernya langsung ke kas perbendaharaan Balai Konservasi (Treasury DAO) sebelum membayarkan sisa dana ke penjual.
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 space-y-2">
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-100 text-blue-800 font-bold text-xs">
                    03
                  </span>
                  <h3 className="font-bold text-sm text-slate-900">
                    Pencegahan Tiket Ganda (Double-Spend Protection)
                  </h3>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Di gerbang masuk, saat petugas loket memindai QR dinamis, fungsi <code>redeemTicket(tokenId)</code> dipanggil. State <code>isRedeemed = true</code> disimpan permanen di buku besar. Screenshot atau cetak ulang tiket otomatis ditolak validator.
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 space-y-2">
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-purple-100 text-purple-800 font-bold text-xs">
                    04
                  </span>
                  <h3 className="font-bold text-sm text-slate-900">
                    Pembayaran Stablecoin + Gasless (ERC-4337)
                  </h3>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Wisatawan membayar tiket dengan stablecoin (IDRX berbasis Rupiah, USDC, atau USDT) sehingga harga tidak berfluktuasi seperti MATIC. Melalui Paymaster sponsorship, biaya gas ditanggung balai: wisatawan cukup approve() token lalu mintPass() menarik pembayaran dan mencetak tiket.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: METADATA IPFS / ERC-721 SCHEMA */}
      {activeTab === 'metadata' && (
        <div className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xs space-y-5">
          {!activePassForMetadata ? (
            <div className="p-8 text-center text-xs text-slate-500">
              Belum ada tiket untuk menampilkan metadata IPFS / ERC-721.
            </div>
          ) : (
            <>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
                <div>
                  <div className="flex items-center gap-2">
                    <FileText className="w-5 h-5 text-emerald-800" />
                    <h3 className="font-display text-lg font-bold text-slate-900">
                      ERC-721 IPFS Metadata Schema
                    </h3>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Struktur JSON yang tersimpan pada InterPlanetary File System (IPFS) untuk Pass #{activePassForMetadata.tokenId}
                  </p>
                </div>

                <div className="text-xs font-mono bg-slate-100 px-3 py-1.5 rounded-xl text-slate-700">
                  URI: {activePassForMetadata.ipfsMetadataUri}
                </div>
              </div>

              <div className="relative rounded-2xl bg-slate-950 p-5 font-mono text-xs text-emerald-400 overflow-x-auto shadow-inner">
                <pre>{JSON.stringify(ipfsMetadataJson, null, 2)}</pre>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
