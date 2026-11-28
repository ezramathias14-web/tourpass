import React, { useRef, useState } from 'react';
import { SmartPass } from '../data/destinations';
import { maskNik } from '../data/antiCalo';
import { api, ApiError } from '../api/client';
import { FormResult, validateCheckoutForm, validateTransferForm } from '../data/formValidation';
import { randomNik, runBotAttack } from '../data/botSimulation';
import { sound } from '../utils/sound';
import { Play, PlayCircle, CheckCircle2, XCircle, Loader2, Trash2 } from 'lucide-react';

interface Props {
  passes: SmartPass[];
  walletAddress: string;
  onDataChanged: () => void;
}

type Outcome = { blocked: boolean; summary: string; response: string };
type LogEntry = { id: number; title: string; lines: string[]; outcome?: Outcome; running: boolean };

const describeError = (err: unknown) =>
  err instanceof ApiError ? `HTTP ${err.status} ${err.code}: ${err.message}` : 'Server tidak dapat dihubungi';

const DEMO_DEST = { destId: 'komodo', visitDate: 'Minggu, 12 Okt', slotTime: '07:30' };

// Pengisian form oleh manusia normal: tombol verifikasi ditahan 1,6 dtk & form diisi 8 dtk
const HUMAN_FORM = { humanVerified: true, holdMs: 1600, formSeconds: 8 };

const NOT_BLOCKED = 'Lolos (seharusnya ditolak)';
const NEED_PASS: Outcome = { blocked: false, summary: 'Butuh 1 tiket aktif di dompet', response: '-' };

export const AntiCaloSimulator: React.FC<Props> = ({ passes, walletAddress, onDataChanged }) => {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [runningAll, setRunningAll] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const seq = useRef(0);

  const activePass = passes.find((p) => p.status === 'active');

  /** Ubah hasil validasi form frontend menjadi baris terminal; penolakan dicatat ke statistik. */
  const formOutcome = async (result: FormResult, tokenId?: number): Promise<Outcome> => {
    if (result.ok) return { blocked: false, summary: NOT_BLOCKED, response: 'validasi lolos' };
    if (result.kind) {
      await api.recordRejection(result.kind, result.count, { tokenId, detail: result.message }).catch(() => undefined);
    }
    const detail = result.guestErrors ? ` ${JSON.stringify(result.guestErrors)}` : '';
    return { blocked: true, summary: result.message ?? 'Ditolak', response: `${result.code}${detail}` };
  };

  const checkout = (guests: { name: string; nik: string }[], overrides: Partial<typeof HUMAN_FORM> = {}) =>
    validateCheckoutForm({ ...HUMAN_FORM, ...overrides, ...DEMO_DEST, existingPasses: passes, guests });

  const SCENARIOS: {
    id: string;
    title: string;
    desc: string;
    run: (log: (l: string) => void) => Promise<Outcome>;
  }[] = [
    {
      id: 'double-nik',
      title: 'NIK ganda dalam 1 pesanan',
      desc: 'Calo memakai 1 KTP untuk 3 tiket',
      run: async (log) => {
        const nik = randomNik();
        log(`validateCheckoutForm · 3 pengunjung, semua NIK ${maskNik(nik)}`);
        return formOutcome(checkout([{ name: 'Calo Satu', nik }, { name: 'Calo Dua', nik }, { name: 'Calo Tiga', nik }]));
      }
    },
    {
      id: 'nik-holds',
      title: 'NIK sudah punya tiket',
      desc: 'Beli lagi destinasi & tanggal yang sama',
      run: async (log) => {
        if (!activePass) return NEED_PASS;
        log(`validateCheckoutForm · NIK ${maskNik(activePass.holderNik)} · ${activePass.destId} · ${activePass.visitDate}`);
        return formOutcome(
          validateCheckoutForm({
            ...HUMAN_FORM,
            existingPasses: passes,
            destId: activePass.destId,
            visitDate: activePass.visitDate,
            guests: [{ name: activePass.holderName, nik: activePass.holderNik }]
          })
        );
      }
    },
    {
      id: 'nik-invalid',
      title: 'NIK palsu / asal ketik',
      desc: 'NIK 12345 & kode provinsi ngawur',
      run: async (log) => {
        log('validateCheckoutForm · NIK "12345" dan "9999123456780001"');
        return formOutcome(
          checkout([
            { name: 'Calo Asal', nik: '12345' },
            { name: 'Calo Ngawur', nik: '9999123456780001' }
          ])
        );
      }
    },
    {
      id: 'borong',
      title: 'Borong 6 tiket sekaligus',
      desc: 'Melebihi batas 4 tiket per transaksi',
      run: async (log) => {
        log('validateCheckoutForm · 6 pengunjung dengan NIK berbeda');
        return formOutcome(checkout(Array.from({ length: 6 }, (_, i) => ({ name: `Tamu Calo ${i + 1}`, nik: randomNik() }))));
      }
    },
    {
      id: 'no-verify',
      title: 'Lewati verifikasi manusia',
      desc: 'Tombol tekan-tahan tidak dipakai',
      run: async (log) => {
        log('validateCheckoutForm · humanVerified=false, holdMs=0');
        return formOutcome(checkout([{ name: 'Bot Calo', nik: randomNik() }], { humanVerified: false, holdMs: 0 }));
      }
    },
    {
      id: 'too-fast',
      title: 'Bot isi form 0,3 detik',
      desc: 'Pola auto-fill skrip calo',
      run: async (log) => {
        log('validateCheckoutForm · form terisi dalam 0,3 dtk');
        return formOutcome(checkout([{ name: 'Bot Cepat', nik: randomNik() }], { formSeconds: 0.3 }));
      }
    },
    {
      id: 'markup',
      title: 'Jual ulang 3x harga',
      desc: 'Pengalihan tiket dengan mark-up',
      run: async (log) => {
        if (!activePass) return NEED_PASS;
        const price = activePass.pricePaid * 3;
        log(`validateTransferForm · tiket #${activePass.tokenId} · harga Rp ${price.toLocaleString('id-ID')}`);
        return formOutcome(
          validateTransferForm({ pass: activePass, allPasses: passes, name: 'Pembeli dari Calo', nik: randomNik(), price }),
          activePass.tokenId
        );
      }
    },
    {
      id: 'screenshot',
      title: 'Screenshot QR di gerbang',
      desc: 'Kode QR lama dibagikan di medsos',
      run: async (log) => {
        if (!activePass) return NEED_PASS;
        const oldCode = 'SEC-' + Math.random().toString(16).slice(2, 10).toUpperCase();
        log(`POST /api/gate/scan · tiket #${activePass.tokenId} · kode screenshot ${oldCode}`);
        const r = await api.scanGate({ tokenId: activePass.tokenId, code: oldCode, ktpNik: activePass.holderNik });
        return {
          blocked: r.status !== 'valid',
          summary: r.status === 'stale' ? 'Ditolak: signature QR kedaluwarsa' : `Hasil: ${r.status}`,
          response: JSON.stringify({ status: r.status })
        };
      }
    },
    {
      id: 'ktp',
      title: 'KTP beda dengan tiket',
      desc: 'Tiket hasil beli dari calo',
      run: async (log) => {
        if (!activePass) return NEED_PASS;
        const { code } = await api.getQr(activePass.tokenId);
        const ktp = randomNik();
        log(`POST /api/gate/scan · QR asli ${code} · KTP ${maskNik(ktp)} (tiket a.n. ${activePass.holderName})`);
        const r = await api.scanGate({ tokenId: activePass.tokenId, code, ktpNik: ktp });
        return {
          blocked: r.status !== 'valid',
          summary: r.status === 'mismatch' ? 'Ditolak: NIK KTP tidak cocok' : `Hasil: ${r.status}`,
          response: JSON.stringify({ status: r.status, ktp: r.ktpNikMasked })
        };
      }
    },
    {
      id: 'double-spend',
      title: 'Tiket dipakai 2x',
      desc: 'Beli tiket uji → masuk → masuk lagi',
      run: async (log) => {
        const nik = randomNik();
        const guests = [{ name: 'Uji Double-Spend', nik }];
        const check = checkout(guests);
        log(`validateCheckoutForm (pengisian normal) → ${check.ok ? 'lolos' : check.code}`);
        if (!check.ok) return { blocked: false, summary: 'Form tiket uji tidak lolos', response: String(check.code) };
        log('POST /api/orders · simpan 1 tiket uji (Komodo, IDRX)');
        let tokenId: number;
        try {
          const order = await api.createOrder({ wallet: walletAddress, ...DEMO_DEST, paySymbol: 'IDRX', guests });
          tokenId = order.tokenIds[0];
        } catch (err) {
          return { blocked: false, summary: 'Gagal membeli tiket uji', response: describeError(err) };
        }
        const { code } = await api.getQr(tokenId);
        const first = await api.scanGate({ tokenId, code, ktpNik: nik });
        log(`Scan #1 tiket #${tokenId} → ${first.status}`);
        const second = await api.scanGate({ tokenId, code, ktpNik: nik });
        log(`Scan #2 tiket #${tokenId} → ${second.status}`);
        return {
          blocked: first.status === 'valid' && second.status === 'replay',
          summary: second.status === 'replay' ? 'Scan pertama masuk, scan kedua ditolak' : `Hasil: ${second.status}`,
          response: JSON.stringify({ scan1: first.status, scan2: second.status })
        };
      }
    },
    {
      id: 'bot-500',
      title: 'Bot isi form 500x',
      desc: 'Memborong kuota sekaligus',
      run: async (log) => {
        log('runBotAttack · 500 pengisian form dengan pola bot');
        const r = runBotAttack(500, passes);
        await api.recordRejection('bot', r.blocked).catch(() => undefined);
        return {
          blocked: r.allowed === 0,
          summary: `${r.blocked} ditolak validasi form, ${r.allowed} lolos`,
          response: r.breakdown.map((b) => `${b.code}=${b.count}`).join(' ')
        };
      }
    }
  ];

  const runScenario = async (s: (typeof SCENARIOS)[number]) => {
    const id = ++seq.current;
    setBusyId(s.id);
    setLogs((prev) => [{ id, title: s.title, lines: [], running: true }, ...prev].slice(0, 20));
    const log = (line: string) =>
      setLogs((prev) => prev.map((e) => (e.id === id ? { ...e, lines: [...e.lines, line] } : e)));
    let outcome: Outcome;
    try {
      outcome = await s.run(log);
    } catch (err) {
      outcome = { blocked: false, summary: 'Simulasi gagal dijalankan', response: describeError(err) };
    }
    if (outcome.blocked) sound.success();
    else sound.error();
    setLogs((prev) => prev.map((e) => (e.id === id ? { ...e, outcome, running: false } : e)));
    setBusyId(null);
    onDataChanged();
  };

  const runAll = async () => {
    setRunningAll(true);
    for (const s of SCENARIOS) await runScenario(s);
    setRunningAll(false);
  };

  const finished = logs.filter((l) => l.outcome);
  const blockedCount = finished.filter((l) => l.outcome?.blocked).length;

  return (
    <div className="pt-2 grid grid-cols-1 lg:grid-cols-5 gap-2">
      {/* Daftar skenario */}
      <div className="lg:col-span-3">
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <span className="text-[11px] text-white/80">
            Klik skenario: form diuji oleh <strong className="text-emerald-300">validasi frontend</strong>, skenario gerbang
            dikirim ke server. Hasilnya tampil di terminal.
          </span>
          <button
            type="button"
            onClick={runAll}
            disabled={runningAll || busyId !== null}
            className="shrink-0 flex items-center gap-1 rounded-lg bg-rose-600 hover:bg-rose-500 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer disabled:opacity-60"
          >
            {runningAll ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <PlayCircle className="h-3.5 w-3.5" />}
            <span>{runningAll ? 'Menjalankan…' : 'Jalankan semua'}</span>
          </button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-1.5">
          {SCENARIOS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => runScenario(s)}
              disabled={busyId !== null}
              className={`text-left rounded-lg border px-2 py-1.5 transition-colors cursor-pointer disabled:cursor-wait ${
                busyId === s.id ? 'border-amber-300 bg-amber-400/20' : 'border-white/15 bg-white/5 hover:bg-white/15'
              }`}
            >
              <span className="flex items-start gap-1 text-[11px] font-bold text-white leading-tight">
                {busyId === s.id ? <Loader2 className="h-3 w-3 shrink-0 animate-spin" /> : <Play className="h-3 w-3 mt-px shrink-0 text-rose-300" />}
                <span>{s.title}</span>
              </span>
              <span className="block text-[10px] text-white/60 leading-snug">{s.desc}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Terminal hasil */}
      <div className="lg:col-span-2 rounded-xl bg-black/50 border border-white/10 p-2 font-mono text-[10px] text-slate-300 h-40 overflow-y-auto">
        <div className="flex items-center justify-between text-white/70 mb-1 font-sans">
          <span className="text-[10px] font-bold">
            Terminal validasi{finished.length > 0 && ` · ${blockedCount}/${finished.length} serangan diblokir`}
          </span>
          {logs.length > 0 && (
            <button type="button" onClick={() => setLogs([])} className="flex items-center gap-1 text-[10px] text-white/50 hover:text-white cursor-pointer">
              <Trash2 className="h-3 w-3" /> Bersihkan
            </button>
          )}
        </div>
        {logs.length === 0 && <div className="text-white/40">$ menunggu simulasi…</div>}
        {logs.map((e) => (
          <div key={e.id} className="mb-1.5 border-b border-white/5 pb-1">
            <div className="text-white font-bold">▶ {e.title}</div>
            {e.lines.map((l, i) => (
              <div key={i} className="text-slate-400">  {l}</div>
            ))}
            {e.running && <div className="text-amber-300">  … memeriksa</div>}
            {e.outcome && (
              <>
                <div className="text-slate-500 break-all">  ← {e.outcome.response}</div>
                <div className={`flex items-center gap-1 font-bold ${e.outcome.blocked ? 'text-emerald-300' : 'text-rose-300'}`}>
                  {e.outcome.blocked ? <CheckCircle2 className="h-3 w-3" /> : <XCircle className="h-3 w-3" />}
                  {e.outcome.blocked ? 'DIBLOKIR' : 'PERLU DICEK'} · {e.outcome.summary}
                </div>
              </>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
