import React, { useState } from 'react';
import { BlockchainTransaction, SMART_CONTRACT } from '../data/blockchain';
import { 
  X, 
  CheckCircle2, 
  Copy, 
  ExternalLink, 
  Layers, 
  Clock, 
  Coins, 
  Database,
  ArrowRight
} from 'lucide-react';
import { sound } from '../utils/sound';

interface Props {
  transaction: BlockchainTransaction | null;
  onClose: () => void;
}

export const TxDetailsModal: React.FC<Props> = ({ transaction, onClose }) => {
  const [copiedHash, setCopiedHash] = useState(false);

  if (!transaction) return null;

  const handleCopy = () => {
    navigator.clipboard.writeText(transaction.txHash);
    setCopiedHash(true);
    sound.tap();
    setTimeout(() => setCopiedHash(false), 2000);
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
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                <span>Status: SUCCESS</span>
              </span>
              <span className="text-[11px] font-mono text-slate-400">
                Blok #{transaction.blockNumber}
              </span>
            </div>
            <h3 className="font-display text-lg font-bold text-[#1B382B] mt-1">
              Rincian Transaksi Blockchain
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
            <span className="text-slate-500">Alamat Smart Contract (Interacted With):</span>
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
        <div className="rounded-2xl bg-emerald-50/70 border border-emerald-200 p-3.5 text-xs text-emerald-950">
          <span className="font-bold block mb-0.5">Catatan Log Konsensus:</span>
          <span>{transaction.details}</span>
        </div>

        {/* External Link */}
        <div className="pt-2 flex justify-end">
          <a
            href={`${SMART_CONTRACT.explorerBaseUrl}/tx/${transaction.txHash}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
          >
            <span>Buka di PolygonScan Amoy</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>
    </div>
  );
};
