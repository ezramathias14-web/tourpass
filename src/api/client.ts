import { SmartPass } from '../data/destinations';
import { BlockchainBlock, BlockchainTransaction } from '../data/blockchain';
import { AntiCaloStats, ScalperReport } from '../data/antiCalo';
import { StableBalances, StablecoinSymbol } from '../data/stablecoins';
import { RejectionKind } from '../data/formValidation';

/** Error dari API: `code` dan field tambahan (mis. guestErrors) diteruskan apa adanya. */
export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public data: Record<string, any> = {}) {
    super(message);
  }
}

/**
 * Mode API: 'server' (default, Express + SQLite) atau 'local' (data di browser, untuk hosting statis).
 * Diatur saat build lewat VITE_API_MODE; lihat `npm run build:static`.
 */
export const API_MODE: 'server' | 'local' = import.meta.env.VITE_API_MODE === 'local' ? 'local' : 'server';

const request = async <T>(method: string, path: string, body?: unknown): Promise<T> => {
  if (API_MODE === 'local') {
    const { handleLocalRequest, LocalApiError } = await import('./localBackend');
    try {
      return (await handleLocalRequest(method, path, body)) as T;
    } catch (err) {
      if (err instanceof LocalApiError) throw new ApiError(err.status, err.code, err.message);
      throw err;
    }
  }
  const res = await fetch(`/api${path}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.code || 'HTTP_' + res.status, data.error || 'Permintaan gagal', data);
  return data as T;
};

export interface AppState {
  wallet: { address: string; matic: number; balances: StableBalances };
  passes: SmartPass[];
  quotas: { dest_id: string; visit_date: string; remaining: number }[];
  blocks: BlockchainBlock[];
  transactions: BlockchainTransaction[];
  reports: ScalperReport[];
  stats: AntiCaloStats;
}

export type GuestPayload = { name: string; nik: string };

export type GateScanResult = {
  status: 'valid' | 'replay' | 'stale' | 'mismatch' | 'not_found';
  pass?: SmartPass;
  txHash?: string;
  blockNumber?: number;
  ktpNikMasked?: string;
};

export const api = {
  getState: (wallet: string) => request<AppState>('GET', `/state?wallet=${encodeURIComponent(wallet)}`),

  /** Catat penolakan form (validasi frontend) ke statistik Pusat Anti-Calo. */
  recordRejection: (kind: RejectionKind, count = 1, extra: { tokenId?: number; detail?: string } = {}) =>
    request<{ ok: true; stats: AntiCaloStats }>('POST', '/rejections', { kind, count, ...extra }),
  /** Simpan pesanan yang sudah lolos validasi form di frontend. */
  createOrder: (body: {
    wallet: string;
    destId: string;
    visitDate: string;
    slotTime: string;
    paySymbol: StablecoinSymbol;
    guests: GuestPayload[];
  }) =>
    request<{ orderId: string; tokenIds: number[]; txHash: string; totalIdr: number; tokenAmount: number; paySymbol: StablecoinSymbol }>(
      'POST',
      '/orders',
      body
    ),

  getQr: (tokenId: number) => request<{ code: string; expiresInMs: number }>('GET', `/passes/${tokenId}/qr`),
  transferPass: (tokenId: number, body: { wallet: string; name: string; nik: string; price: number }) =>
    request<{ ok: true }>('POST', `/passes/${tokenId}/transfer`, body),
  verifyTicket: (code: string) =>
    request<{ found: boolean; pass?: SmartPass }>('GET', `/verify/${encodeURIComponent(code.trim() || '-')}`),

  scanGate: (body: { tokenId: number; code: string; ktpNik: string }) => request<GateScanResult>('POST', '/gate/scan', body),

  submitReport: (report: Omit<ScalperReport, 'id' | 'reportedAt' | 'status'>) => request<{ id: string }>('POST', '/reports', report),
  faucet: (wallet: string) => request<{ ok: true }>('POST', `/wallets/${wallet}/faucet`),
  reset: () => request<{ ok: true }>('POST', '/reset')
};
