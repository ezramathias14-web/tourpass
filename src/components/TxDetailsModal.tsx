import React, { useEffect, useState } from 'react';
import {
  BlockchainTransaction,
  SMART_CONTRACT,
  TX_STATUS_META,
  normalizeTransactionStatus
} from '../data/blockchain';
import {
  X,
  CheckCircle2,
  Copy,
  ExternalLink,
  AlertTriangle,
  Globe,
  RefreshCw,
  ShieldAlert,
  Clock,
  XCircle
} from 'lucide-react';
import { sound } from '../utils/sound';
import { POLYGON_AMOY, TxRpcVerification, verifyTxOnPolygonAmoy } from '../utils/web3';

interface Props {
  transaction: BlockchainTransaction | null;
  onClose: () => void;
}

export const TxDetailsModal: React.FC<Props> = ({ transaction, onClose }) => {
  const [copiedHash, setCopiedHash] = useState(false);
  const [checkingRpc, setCheckingRpc] = useState(false);
  const [rpcResult, setRpcResult] = useState<TxRpcVerification | null>(null);

  useEffect(() => {
    setRpcResult(null);
    setCheckingRpc(false);
  }, [transaction?.txHash]);

  if (!transaction) return null;

  const txStatus = normalizeTransactionStatus(transaction.status);
  const statusMeta = TX_STATUS_META[txStatus];
  const StatusIcon =
    txStatus === 'SUCCESS'
      ? CheckCircle2
      : txStatus === 'REVERTED'
      ? ShieldAlert
      : txStatus === 'PENDING'
      ? Clock
      : XCircle;
  const isConfirmedOnChain =
    Boolean(transaction.isOnChain) ||
    rpcResult?.status === 'confirmed' ||
    rpcResult?.status === 'pending' ||
    rpcResult?.status === 'reverted';

  const handleCopy = () => {
    navigator.clipboard.writeText(transaction.txHash);
    setCopiedHash(true);
    sound.tap();
    setTimeout(() => setCopiedHash(false), 2000);
  };

  const handleVerifyRpc = async () => {
    sound.tap();
    setCheckingRpc(true);
    try {
      const res = await verifyTxOnPolygonAmoy(transaction.txHash);
      setRpcResult(res);
    } finally {
      setCheckingRpc(false);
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

      <div className="relative z-10 w-full max-w-xl rounded-3xl border border-[#E5DFD5] bg-white p-6 sm:p-7 text-slate-800 shadow-2xl space-y-5">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-slate-100 pb-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${statusMeta.chipClass}`}>
                <StatusIcon className={`w-3 h-3 ${txStatus === 'PENDING' ? 'animate-pulse' : ''}`} />
                <span>Status: {statusMeta.label} ({statusMeta.labelId})</span>
              </span>

              {isConfirmedOnChain ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-purple-100 px-2 py-0.5 text-[10px] font-bold text-purple-800">
                  <Globe className="w-3 h-3" />
                  <span>On-Chain Polygon Amoy</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                  <AlertTriangle className="w-3 h-3" />
                  <span>Simulasi Lokal (Off-Chain)</span>
                </span>
              )}

              <span className="text-[11px] font-mono text-slate-400">
                Blok #{transaction.blockNumber}
              </span>
            </div>
            <h3 className="font-display text-lg font-bold text-[#1B382B] mt-1">
              Rincian Riwayat &amp; Transaksi
            </h3>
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

        {/* Transaction Hash */}
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 space-y-1">
          <span className="text-[10px] font-bold uppercase text-slate-400 block tracking-wider">
            Transaction Hash (TxID)
          </span>
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-xs font-bold text-slate-800 break-all">
              {transaction.txHash}
            </span>
            <button
              type="button"
              onClick={handleCopy}
              className="flex items-center gap-1 text-xs text-emerald-800 hover:text-emerald-950 font-semibold shrink-0 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>{copiedHash ? 'Tersalin' : 'Salin'}</span>
            </button>
          </div>
        </div>

        {/* Detailed Spec List */}
        <div className="space-y-3 text-xs">
          <div className="flex justify-between py-2 border-b border-slate-100">
            <span className="text-slate-500">Method (Fungsi Kontrak):</span>
            <span className="font-mono font-bold text-slate-900 bg-slate-100 px-2 py-0.5 rounded-md">
              {transaction.method}()
            </span>
          </div>

          <div className="flex justify-between py-2 border-b border-slate-100">
            <span className="text-slate-500">Token ID Smart Pass:</span>
            <span className="font-mono font-bold text-emerald-800">
              #{transaction.tokenId}
            </span>
          </div>

          <div className="flex justify-between py-2 border-b border-slate-100">
            <span className="text-slate-500">Destinasi Taman Nasional:</span>
            <span className="font-semibold text-slate-900">
              {transaction.destName}
            </span>
          </div>

          <div className="flex justify-between py-2 border-b border-slate-100">
            <span className="text-slate-500">Pengirim (Caller):</span>
            <span className="font-mono text-slate-800">
              {transaction.from}
            </span>
          </div>

          <div className="flex justify-between py-2 border-b border-slate-100">
            <span className="text-slate-500">Alamat Kontrak Target:</span>
            <span className="font-mono text-slate-800">
              {transaction.to}
            </span>
          </div>

          <div className="flex justify-between py-2 border-b border-slate-100">
            <span className="text-slate-500">Nilai Transaksi (Value):</span>
            <span className="font-mono font-bold text-slate-900">
              {transaction.valueEth}
            </span>
          </div>

          <div className="flex justify-between py-2 border-b border-slate-100">
            <span className="text-slate-500">Biaya Gas (Gas Fee):</span>
            <span className="font-mono text-slate-600">
              {transaction.gasFee}
            </span>
          </div>

          <div className="flex justify-between py-2 border-b border-slate-100">
            <span className="text-slate-500">Waktu Validasi:</span>
            <span className="text-slate-600">
              {transaction.timestamp}
            </span>
          </div>
        </div>

        {/* Details Note */}
        <div className={`rounded-2xl border p-3.5 text-xs ${statusMeta.noteClass}`}>
          <span className="font-bold block mb-0.5">{statusMeta.noteTitle}</span>
          <span>{transaction.details}</span>
        </div>

        {/* Live Polygon Amoy RPC Verification Box */}
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-xs space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold text-slate-800">
              Verifikasi Langsung Node RPC Polygon Amoy
            </span>
            <button
              type="button"
              onClick={handleVerifyRpc}
              disabled={checkingRpc}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 px-3 py-1.5 text-[11px] font-semibold text-white cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3 h-3 ${checkingRpc ? 'animate-spin' : ''}`} />
              <span>{checkingRpc ? 'Mengecek RPC...' : 'Cek di RPC Amoy'}</span>
            </button>
          </div>
          {rpcResult ? (
            <div
              className={`rounded-xl px-3 py-2 font-mono text-[11px] ${
                rpcResult.status === 'confirmed'
                  ? 'bg-emerald-100 text-emerald-900'
                  : rpcResult.status === 'pending'
                  ? 'bg-blue-100 text-blue-900'
                  : 'bg-amber-100 text-amber-900'
              }`}
            >
              {rpcResult.message}
            </div>
          ) : (
            <p className="text-[11px] text-slate-500">
              {transaction.isOnChain
                ? 'Klik "Cek di RPC Amoy" untuk memverifikasi status hash ini langsung ke jaringan Polygon Amoy.'
                : 'Transaksi ini dicatat pada buku besar simulasi lokal (SQLite) dan belum di-broadcast ke testnet Polygon Amoy.'}
            </p>
          )}
        </div>

        {/* External Link */}
        <div className="pt-1 flex items-center justify-between gap-3">
          {!isConfirmedOnChain ? (
            <>
              <span className="text-[11px] text-amber-700 font-medium">
                Tidak ditautkan ke PolygonScan karena hash berstatus simulasi lokal.
              </span>
              <span
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-200 text-slate-500 text-xs font-semibold cursor-not-allowed shrink-0"
                title="Hash simulasi lokal tidak tersedia di PolygonScan Amoy"
              >
                <span>Buka di PolygonScan Amoy</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </span>
            </>
          ) : (
            <>
              <span className="text-[11px] text-emerald-700 font-medium">
                Hash terverifikasi di {POLYGON_AMOY.name}.
              </span>
              <a
                href={`${SMART_CONTRACT.explorerBaseUrl}/tx/${transaction.txHash}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer shrink-0"
              >
                <span>Buka di PolygonScan Amoy</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
