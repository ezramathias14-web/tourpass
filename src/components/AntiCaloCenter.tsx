import React, { useEffect, useRef, useState } from 'react';
import { Destination, SmartPass } from '../data/destinations';
import {
  ANTI_CALO_RULES,
  AntiCaloStats,
  ScalperReport,
  formatTicketCode,
  maskNik,
  parseTicketCode
} from '../data/antiCalo';
import {
  ShieldCheck,
  Fingerprint,
  IdCard,
  Ban,
  QrCode,
  Repeat,
  ScanFace,
  Bot,
  Search,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Megaphone,
  Send,
  Zap
} from 'lucide-react';
import { sound } from '../utils/sound';
import { api, ApiError } from '../api/client';
import { validateReportForm, validateTicketCodeForm } from '../data/formValidation';
import { runBotAttack as simulateBots, BotAttackResult } from '../data/botSimulation';

interface Props {
  passes: SmartPass[];
  destinations: Destination[];
  stats: AntiCaloStats;
  reports: ScalperReport[];
  onSubmitReport: (report: Omit<ScalperReport, 'id' | 'reportedAt' | 'status'>) => Promise<void>;
  onDataChanged: () => void; // muat ulang statistik setelah server mencatat penolakan
}

const LAYERS = [
  {
    icon: Bot,
    title: 'Verifikasi manusia & deteksi bot',
    desc: `Tombol tekan-tahan ${ANTI_CALO_RULES.humanHoldMs / 1000} detik dan deteksi form yang diisi < ${ANTI_CALO_RULES.minFormSeconds} detik.`,
    where: 'Checkout'
  },
  {
    icon: IdCard,
    title: '1 NIK = 1 tiket per kunjungan',
    desc: 'NIK divalidasi (16 digit, kode provinsi, tanggal lahir) dan tidak bisa dipakai dua kali untuk destinasi & tanggal yang sama.',
    where: 'Checkout · Kontrak'
  },
  {
    icon: Ban,
    title: `Maks. ${ANTI_CALO_RULES.maxTicketsPerOrder} tiket per transaksi`,
    desc: 'Mencegah penimbunan kuota dalam jumlah besar oleh satu akun.',
    where: 'Checkout · Kontrak'
  },
  {
    icon: QrCode,
    title: 'QR dinamis berganti tiap 15 detik',
    desc: 'Tangkapan layar atau QR yang dibagikan di media sosial otomatis kedaluwarsa.',
    where: 'Tiket · Gerbang'
  },
  {
    icon: Repeat,
    title: 'Pengalihan resmi tanpa mark-up',
    desc: `Tiket hanya bisa dialihkan ${ANTI_CALO_RULES.maxTransfersPerTicket}x ke NIK baru, dengan harga maksimal sama dengan harga beli.`,
    where: 'Tiket · Kontrak'
  },
  {
    icon: ScanFace,
    title: 'Cocokkan KTP fisik di gerbang',
    desc: 'Petugas menolak masuk jika NIK di KTP berbeda dengan NIK yang tercetak di tiket.',
    where: 'Gerbang'
  }
];

export const AntiCaloCenter: React.FC<Props> = ({
  passes,
  destinations,
  stats,
  reports,
  onSubmitReport,
  onDataChanged
}) => {
  // Cek keaslian tiket
  const [codeInput, setCodeInput] = useState('');
  const [checkResult, setCheckResult] = useState<
    | { kind: 'valid' | 'used'; pass: SmartPass; dest?: Destination }
    | { kind: 'fake'; code: string }
    | null
  >(null);

  // Simulasi serangan bot
  const BOT_REQUESTS = 500;
  const [attackRunning, setAttackRunning] = useState(false);
  const [attackSent, setAttackSent] = useState(0);
  const [attackResult, setAttackResult] = useState<BotAttackResult | null>(null);
  const attackTimer = useRef<number | null>(null);

  // Lapor calo
  const [platform, setPlatform] = useState('Instagram');
  const [contact, setContact] = useState('');
  const [reportDest, setReportDest] = useState(destinations[0]?.shortName || '');
  const [offeredPrice, setOfferedPrice] = useState('');
  const [note, setNote] = useState('');
  const [reportError, setReportError] = useState<string | null>(null);
  const [reportSent, setReportSent] = useState(false);

  useEffect(() => () => {
    if (attackTimer.current) window.clearInterval(attackTimer.current);
  }, []);

  const handleCheck = async () => {
    const formCheck = validateTicketCodeForm(codeInput);
    try {
      const res = formCheck.ok ? await api.verifyTicket(codeInput) : { found: false as const };
      if (!res.found || !res.pass) {
        sound.error();
        setCheckResult({ kind: 'fake', code: codeInput.trim() || '(kosong)' });
        await api.recordRejection('fake');
      } else {
        sound.success();
        const found = res.pass;
        setCheckResult({
          kind: found.status === 'redeemed' ? 'used' : 'valid',
          pass: found,
          dest: destinations.find((d) => d.id === found.destId)
        });
      }
      onDataChanged();
    } catch {
      sound.error();
    }
  };

  /** 500 pengisian form oleh bot dijalankan lewat validasi form frontend yang sama dengan checkout. */
  const runBotAttack = async () => {
    if (attackRunning) return;
    sound.warning();
    setAttackRunning(true);
    setAttackSent(0);
    setAttackResult(null);
    const result = simulateBots(BOT_REQUESTS, passes);
    let sent = 0;
    await new Promise<void>((resolve) => {
      attackTimer.current = window.setInterval(() => {
        sent = Math.min(BOT_REQUESTS, sent + 17);
        setAttackSent(sent);
        if (sent >= BOT_REQUESTS) {
          if (attackTimer.current) window.clearInterval(attackTimer.current);
          attackTimer.current = null;
          resolve();
        }
      }, 40);
    });
    setAttackResult(result);
    sound.success();
    await api.recordRejection('bot', result.blocked).catch(() => undefined);
    setAttackRunning(false);
    onDataChanged();
  };

  const handleReport = async () => {
    const check = validateReportForm({ contact, offeredPrice, note });
    if (!check.ok) {
      sound.warning();
      setReportError(check.message ?? null);
      return;
    }
    try {
      await onSubmitReport({
        platform,
        contact: contact.trim(),
        destName: reportDest,
        offeredPrice: Number(offeredPrice) || 0,
        note: note.trim() || 'Tanpa keterangan tambahan.'
      });
    } catch (err) {
      sound.error();
      setReportError(err instanceof ApiError ? err.message : 'Laporan gagal dikirim.');
      return;
    }
    sound.success();
    setContact('');
    setOfferedPrice('');
    setNote('');
    setReportError(null);
    setReportSent(true);
    setTimeout(() => setReportSent(false), 3000);
  };

  const statCards = [
    { label: 'Percobaan bot diblokir', value: stats.botsBlocked, tone: 'text-rose-700' },
    { label: 'NIK ganda / tidak valid ditolak', value: stats.nikRejected, tone: 'text-amber-700' },
    { label: 'Pengalihan mark-up digagalkan', value: stats.overpriceReverted, tone: 'text-[#D96549]' },
    { label: 'Tiket palsu / calo ditolak', value: stats.fakeTicketsRejected, tone: 'text-emerald-800' }
  ];

  return (
    <div className="space-y-8">
      {/* Header */}
      <section className="rounded-3xl bg-[#1B382B] text-white p-6 sm:p-10 shadow-md overflow-hidden relative">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-300">
          <ShieldCheck className="w-4 h-4" />
          <span>Pusat Anti-Calo TourPass</span>
        </div>
        <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight mt-2 max-w-2xl text-balance">
          Calo tidak punya celah: tiket terikat NIK, harga tidak bisa dinaikkan.
        </h2>
        <p className="text-sm text-emerald-100/90 mt-3 max-w-2xl leading-relaxed">
          Enam lapis perlindungan bekerja dari saat Anda memesan hingga melewati gerbang. Angka di bawah
          diperbarui setiap kali sistem menolak percobaan percaloan di aplikasi ini.
        </p>

        <div className="mt-6 grid grid-cols-2 lg:grid-cols-4 gap-3">
          {statCards.map((c) => (
            <div key={c.label} className="rounded-2xl bg-white p-4">
              <span className={`font-mono text-2xl sm:text-3xl font-bold block ${c.tone}`}>
                {c.value.toLocaleString('id-ID')}
              </span>
              <span className="text-[11px] text-slate-600 font-medium">{c.label}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Protection layers */}
      <section>
        <h3 className="font-display text-xl sm:text-2xl font-bold text-[#1B382B]">6 lapis perlindungan</h3>
        <p className="text-xs sm:text-sm text-slate-600 mt-1">Setiap aturan benar-benar dijalankan di bagian aplikasi yang disebutkan.</p>
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {LAYERS.map((l, i) => {
            const Icon = l.icon;
            return (
              <div key={l.title} className="rounded-2xl bg-white border border-[#E5DFD5] p-5 shadow-xs">
                <div className="flex items-center justify-between">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-[#244436]">
                    <Icon className="h-4.5 w-4.5" />
                  </span>
                  <span className="font-mono text-[11px] text-slate-400">0{i + 1}</span>
                </div>
                <h4 className="mt-3 font-bold text-sm text-slate-900">{l.title}</h4>
                <p className="mt-1 text-xs text-slate-600 leading-relaxed">{l.desc}</p>
                <span className="mt-3 inline-block rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                  Aktif di: {l.where}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Ticket authenticity check */}
        <section className="rounded-3xl bg-white border border-[#E5DFD5] p-6 shadow-xs">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#D96549]">
            <Search className="w-4 h-4" />
            <span>Cek keaslian tiket</span>
          </div>
          <h3 className="font-display text-lg font-bold text-[#1B382B] mt-1">Mau beli tiket dari orang lain? Cek dulu.</h3>
          <p className="text-xs text-slate-600 mt-1">
            Masukkan kode tiket (mis. <span className="font-mono">{formatTicketCode(passes[0]?.tokenId ?? 1042)}</span>). Ingat: tiket
            sah hanya bisa dipakai pemilik NIK yang tercetak, kecuali dialihkan resmi.
          </p>

          <div className="mt-4 flex gap-2">
            <input
              type="text"
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') handleCheck(); }}
              placeholder="TP-2026-BRM-xxxx"
              className="flex-1 min-w-0 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-mono text-slate-900 focus:bg-white focus:outline-none focus:border-emerald-700"
            />
            <button
              type="button"
              onClick={handleCheck}
              className="shrink-0 rounded-xl bg-[#244436] hover:bg-[#1A3328] px-4 py-2 text-xs font-bold text-white cursor-pointer"
            >
              Periksa
            </button>
          </div>

          {checkResult && checkResult.kind === 'fake' && (
            <div className="mt-4 rounded-2xl border border-rose-300 bg-rose-50 p-4 text-xs text-rose-900">
              <div className="flex items-center gap-2 font-bold text-sm">
                <XCircle className="h-5 w-5 text-rose-600" />
                <span>Tidak terdaftar — kemungkinan tiket palsu</span>
              </div>
              <p className="mt-1">
                Kode <span className="font-mono font-bold">{checkResult.code}</span> tidak ada di buku besar TourPass. Jangan
                transfer uang, dan laporkan penjualnya lewat formulir di samping.
              </p>
            </div>
          )}

          {checkResult && checkResult.kind !== 'fake' && (
            <div className={`mt-4 rounded-2xl border p-4 text-xs ${checkResult.kind === 'valid' ? 'border-emerald-300 bg-emerald-50 text-emerald-950' : 'border-amber-300 bg-amber-50 text-amber-950'}`}>
              <div className="flex items-center gap-2 font-bold text-sm">
                {checkResult.kind === 'valid' ? (
                  <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                ) : (
                  <AlertTriangle className="h-5 w-5 text-amber-600" />
                )}
                <span>{checkResult.kind === 'valid' ? 'Tiket asli & masih aktif' : 'Tiket asli tetapi SUDAH DIPAKAI'}</span>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <div>
                  <span className="text-[10px] uppercase font-bold opacity-60 block">Destinasi</span>
                  <span className="font-semibold">{checkResult.dest?.shortName}</span>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold opacity-60 block">Jadwal</span>
                  <span className="font-semibold">{checkResult.pass.visitDate} · {checkResult.pass.slotTime}</span>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold opacity-60 block">Terikat atas nama</span>
                  <span className="font-semibold">{checkResult.pass.holderName}</span>
                  <span className="font-mono text-[10px] block">{maskNik(checkResult.pass.holderNik)}</span>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold opacity-60 block">Harga maks. pengalihan</span>
                  <span className="font-mono font-bold">Rp {checkResult.pass.pricePaid.toLocaleString('id-ID')}</span>
                </div>
              </div>
              <p className="mt-3 text-[11px] opacity-80">
                {checkResult.kind === 'valid'
                  ? (checkResult.pass.transferCount ?? 0) >= ANTI_CALO_RULES.maxTransfersPerTicket
                    ? 'Tiket ini sudah pernah dialihkan dan tidak bisa dialihkan lagi. Siapa pun yang menawarkannya kepada Anda bukan pemilik sah.'
                    : 'Jika penjual meminta lebih dari harga di atas, itu praktik calo. Pengalihan resmi hanya lewat menu "Alihkan Nama Tiket".'
                  : 'Tiket ini tidak bisa dipakai lagi. Jangan membelinya.'}
              </p>
            </div>
          )}
        </section>

        {/* Bot attack simulation */}
        <section className="rounded-3xl bg-white border border-[#E5DFD5] p-6 shadow-xs">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#D96549]">
            <Zap className="w-4 h-4" />
            <span>Simulasi serangan bot calo</span>
          </div>
          <h3 className="font-display text-lg font-bold text-[#1B382B] mt-1">Apa yang terjadi saat bot memborong kuota?</h3>
          <p className="text-xs text-slate-600 mt-1">
            Bot mengisi form pemesanan {BOT_REQUESTS} kali secepat mungkin. Setiap pengisian diperiksa oleh validasi
            form yang sama dengan checkout, jadi tidak ada yang sampai ke pembayaran.
          </p>

          <div className="mt-4 rounded-2xl bg-slate-950 p-4 font-mono text-[11px] text-slate-300 space-y-1.5">
            <div className="flex justify-between">
              <span>Permintaan terkirim</span>
              <span className="text-white font-bold">{attackSent} / {BOT_REQUESTS}</span>
            </div>
            <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
              <div className="h-full bg-rose-500" style={{ width: `${(attackSent / BOT_REQUESTS) * 100}%` }} />
            </div>
            {(attackResult ? attackResult.breakdown : []).map((b) => (
              <div key={b.code} className="flex justify-between text-rose-300">
                <span>{b.label}</span>
                <span className="font-bold">{b.count}</span>
              </div>
            ))}
            <div className="flex justify-between text-emerald-300">
              <span>Tiket berhasil didapat bot</span>
              <span className="font-bold">{attackResult ? attackResult.allowed : '…'}</span>
            </div>
            {attackResult && (
              <div className="pt-1 text-emerald-300">
                ✓ Kuota tetap aman untuk wisatawan asli. {attackResult.blocked} percobaan ditolak validasi form & dicatat.
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={runBotAttack}
            disabled={attackRunning}
            className="mt-4 w-full flex items-center justify-center gap-2 rounded-xl border border-rose-300 bg-rose-50 hover:bg-rose-100 py-2.5 text-xs font-bold text-rose-900 cursor-pointer disabled:opacity-60"
          >
            <Bot className="h-4 w-4" />
            <span>{attackRunning ? 'Serangan berlangsung…' : 'Jalankan simulasi serangan bot'}</span>
          </button>
        </section>
      </div>

      {/* Report scalper */}
      <section className="rounded-3xl bg-white border border-[#E5DFD5] p-6 shadow-xs">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#D96549]">
              <Megaphone className="w-4 h-4" />
              <span>Lapor calo</span>
            </div>
            <h3 className="font-display text-lg font-bold text-[#1B382B] mt-1">Temukan penjual tiket ilegal?</h3>
            <p className="text-xs text-slate-600 mt-1">
              Laporan diteruskan ke Balai pengelola untuk diverifikasi dan diblokir. Identitas pelapor dirahasiakan.
            </p>

            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2">
              <select
                value={platform}
                onChange={(e) => setPlatform(e.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-emerald-700"
              >
                {['Instagram', 'WhatsApp', 'TikTok', 'Facebook', 'Marketplace', 'Di lokasi'].map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
              <select
                value={reportDest}
                onChange={(e) => setReportDest(e.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-emerald-700"
              >
                {destinations.map((d) => (
                  <option key={d.id}>{d.shortName}</option>
                ))}
              </select>
              <input
                type="text"
                value={contact}
                onChange={(e) => { setContact(e.target.value); setReportError(null); }}
                placeholder="Akun / nomor / nama toko"
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:bg-white focus:outline-none focus:border-emerald-700"
              />
              <input
                type="text"
                inputMode="numeric"
                value={offeredPrice}
                onChange={(e) => setOfferedPrice(e.target.value.replace(/\D/g, ''))}
                placeholder="Harga yang ditawarkan (Rp)"
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-mono text-slate-900 focus:bg-white focus:outline-none focus:border-emerald-700"
              />
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Kronologi singkat"
                rows={2}
                className="sm:col-span-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:bg-white focus:outline-none focus:border-emerald-700"
              />
            </div>
            {reportError && <p className="mt-2 text-[11px] font-semibold text-rose-700">{reportError}</p>}
            <button
              type="button"
              onClick={handleReport}
              className="mt-3 flex items-center gap-1.5 rounded-xl bg-[#244436] hover:bg-[#1A3328] px-5 py-2.5 text-xs font-bold text-white cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" />
              <span>{reportSent ? 'Laporan terkirim ✓' : 'Kirim laporan'}</span>
            </button>
          </div>

          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400 block">
              Laporan terbaru ({reports.length})
            </span>
            <div className="mt-3 space-y-2 max-h-80 overflow-y-auto">
              {reports.map((r) => {
                const dest = destinations.find((d) => d.shortName === r.destName || d.name.startsWith(r.destName));
                const ratio = dest && r.offeredPrice ? r.offeredPrice / dest.basePrice : 0;
                return (
                  <div key={r.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900 truncate">{r.contact}</span>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          r.status === 'diblokir'
                            ? 'bg-emerald-100 text-emerald-800'
                            : r.status === 'diverifikasi'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {r.status === 'diblokir' ? 'Diblokir' : r.status === 'diverifikasi' ? 'Diverifikasi' : 'Diterima'}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500">
                      {r.platform} · {r.destName} · {r.reportedAt} · <span className="font-mono">{r.id}</span>
                    </div>
                    {r.offeredPrice > 0 && (
                      <div className="mt-1 text-[11px] text-slate-700">
                        Ditawarkan <span className="font-mono font-bold">Rp {r.offeredPrice.toLocaleString('id-ID')}</span>
                        {ratio > 1 && <span className="text-rose-700 font-bold"> ({ratio.toFixed(1)}x harga resmi)</span>}
                      </div>
                    )}
                    <p className="mt-1 text-[11px] text-slate-600">{r.note}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      <div className="flex items-center gap-2 text-[11px] text-slate-500">
        <Fingerprint className="h-3.5 w-3.5" />
        <span>Data NIK hanya disimpan sebagai hash di smart contract; yang tampil di layar selalu disamarkan.</span>
      </div>
    </div>
  );
};
