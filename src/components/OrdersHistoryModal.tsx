import React from 'react';
import { SmartPass, Destination } from '../data/destinations';
import { X, Ticket, CheckCircle2 } from 'lucide-react';
import { sound } from '../utils/sound';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  passes: SmartPass[];
  destinations: Destination[];
  userAddress: string;
}

export const OrdersHistoryModal: React.FC<Props> = ({
  isOpen,
  onClose,
  passes,
  destinations,
  userAddress
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
      <div
        className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs"
        onClick={() => {
          sound.tap();
          onClose();
        }}
      />

      <div className="relative z-10 w-full max-w-xl max-h-[85vh] overflow-y-auto rounded-3xl border border-[#E5DFD5] bg-white p-6 text-slate-800 shadow-2xl space-y-5">
        <div className="flex items-start justify-between border-b border-slate-100 pb-4">
          <div>
            <h3 className="font-display text-xl font-bold text-[#1B382B]">
              Riwayat Pemesanan Tiket
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Akun Pemesan: Ezra M. ({userAddress}) · Terverifikasi NIK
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

        {passes.length === 0 ? (
          <div className="py-12 text-center text-slate-500">
            <Ticket className="h-10 w-10 mx-auto text-slate-400 mb-2" />
            <p className="text-sm">Belum ada riwayat tiket di akun ini.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {passes.map((pass) => {
              const dest = destinations.find((d) => d.id === pass.destId);
              return (
                <div
                  key={pass.tokenId}
                  className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-display text-base font-bold text-slate-900">
                      {dest?.name || 'Taman Nasional'}
                    </span>
                    <span
                      className={`font-mono text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${
                        pass.status === 'redeemed'
                          ? 'bg-slate-200 text-slate-600'
                          : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      {pass.status === 'redeemed' ? 'Telah Digunakan' : 'Aktif / Siap Masuk'}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-slate-600 text-[11px]">
                    <div>
                      <span>Jadwal: </span>
                      <strong className="text-slate-900">{pass.visitDate} ({pass.slotTime})</strong>
                    </div>
                    <div>
                      <span>Pos Masuk: </span>
                      <strong className="text-slate-900">{pass.slotNumber}</strong>
                    </div>
                    <div>
                      <span>Kode Booking: </span>
                      <strong className="text-emerald-800 font-mono">TP-2026-BRM-{pass.tokenId}</strong>
                    </div>
                    <div>
                      <span>Tarif Resmi: </span>
                      <strong className="text-slate-900 font-mono">Rp {pass.pricePaid.toLocaleString('id-ID')}</strong>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-200 flex justify-between items-center text-[10px] text-slate-500">
                    <span>Pemegang: {pass.holderName} (NIK: {pass.holderNik})</span>
                    <span className="flex items-center gap-1 text-emerald-700 font-medium">
                      <CheckCircle2 className="w-3 h-3" />
                      <span>E-Tiket Sah</span>
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
