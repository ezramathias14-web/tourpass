import { SmartPass } from '../data/destinations';
import { BlockchainBlock, BlockchainTransaction } from '../data/blockchain';
import { AntiCaloStats, ScalperReport } from '../data/antiCalo';
import { StableBalances, StablecoinSymbol } from '../data/stablecoins';
import { RejectionKind } from '../data/formValidation';
import { DEMO_WALLET } from '../data/demo';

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

// Token sesi dompet disimpan hanya di memori JS (tidak pernah di localStorage/sessionStorage).
let walletAuthSession: { token: string; address: string; mode: 'signature' | 'demo' } | null = null;

export const setWalletAuthSession = (token: string, address: string, mode: 'signature' | 'demo') => {
  walletAuthSession = { token, address: address.toLowerCase(), mode };
};

export const clearWalletAuthSession = () => {
  walletAuthSession = null;
};

export const hasWalletAuthSession = (address: string) =>
  Boolean(walletAuthSession && walletAuthSession.address === address.toLowerCase());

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
  const headers: Record<string, string> = {};
  if (body) headers['Content-Type'] = 'application/json';
  if (walletAuthSession?.token) {
    headers['Authorization'] = `Bearer ${walletAuthSession.token}`;
  }
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: Object.keys(headers).length ? headers : undefined,
      body: body ? JSON.stringify(body) : undefined
    });
  } catch {
    throw new ApiError(0, 'SERVER_UNREACHABLE', 'Tidak dapat terhubung ke server TourPass. Pastikan backend aktif lalu coba lagi.');
  }
  const contentType = res.headers.get('content-type') || '';
  const isJson = contentType.includes('application/json');
  const data = isJson ? await res.json().catch(() => ({})) : {};
  if (!res.ok) {
    if (res.status >= 502 && !data.code) {
      throw new ApiError(res.status, 'SERVER_UNREACHABLE', 'Server backend sedang mati atau tidak merespons. Pastikan server aktif lalu coba lagi.');
    }
    throw new ApiError(res.status, data.code || 'HTTP_' + res.status, data.error || 'Permintaan gagal', data);
  }
  if (!isJson) {
    throw new ApiError(res.status, 'SERVER_UNREACHABLE', 'Respons server tidak valid. Pastikan layanan backend TourPass berjalan.');
  }
  return data as T;
};

const ensureDemoAuthIfNeeded = async (wallet: string) => {
  if (API_MODE === 'local') return;
  if (wallet.toLowerCase() === DEMO_WALLET.toLowerCase() && !hasWalletAuthSession(wallet)) {
    const session = await request<{ token: string; address: string; mode: 'demo'; expiresAt: number }>(
      'POST',
      '/auth/demo-session',
      { address: wallet }
    );
    setWalletAuthSession(session.token, session.address, 'demo');
  }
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
  status: 'valid' | 'replay' | 'stale' | 'mismatch' | 'not_found' | 'onchain_ready' | 'onchain_required';
  permit?: string;
  chainTokenId?: number;
  isOnChain?: boolean;
  pass?: SmartPass;
  txHash?: string;
  blockNumber?: number;
  ktpNikMasked?: string;
};

export const api = {
  checkHealth: () =>
    API_MODE === 'local'
      ? Promise.resolve({ status: 'ok', timestamp: new Date().toISOString() })
      : request<{ status: string; timestamp: string }>('GET', '/health'),

  getState: (wallet: string) => request<AppState>('GET', `/state?wallet=${encodeURIComponent(wallet)}`),

  getDemoSession: async (address = DEMO_WALLET) => {
    if (API_MODE === 'local') {
      setWalletAuthSession('local-demo', address, 'demo');
      return { token: 'local-demo', address, mode: 'demo' as const, expiresAt: Date.now() + 3600_000 };
    }
    const res = await request<{ token: string; address: string; mode: 'demo'; expiresAt: number }>('POST', '/auth/demo-session', { address });
    setWalletAuthSession(res.token, res.address, 'demo');
    return res;
  },

  getWalletChallenge: (address: string) =>
    request<{ address: string; nonce: string; message: string; expiresAt: number }>('POST', '/auth/wallet/challenge', { address }),

  verifyWalletSignature: async (payload: { address: string; nonce: string; signature: string }) => {
    const res = await request<{ token: string; address: string; mode: 'signature'; expiresAt: number }>(
      'POST',
      '/auth/wallet/verify',
      payload
    );
    setWalletAuthSession(res.token, res.address, 'signature');
    return res;
  },

  /** Catat penolakan form (validasi frontend) ke statistik Pusat Anti-Calo. */
  recordRejection: (kind: RejectionKind, count = 1, extra: { tokenId?: number; detail?: string } = {}) =>
    request<{ ok: true; stats: AntiCaloStats }>('POST', '/rejections', { kind, count, ...extra }),

  /** Simpan pesanan dengan validasi penuh & sesi dompet terverifikasi. */
  createOrder: async (body: {
    wallet: string;
    destId: string;
    visitDate: string;
    slotTime: string;
    paySymbol: StablecoinSymbol;
    guests: GuestPayload[];
    idempotencyKey?: string;
    onChainTxHash?: string;
    onChainBlockNumber?: number;
    onChainTokenIds?: number[];
  }) => {
    await ensureDemoAuthIfNeeded(body.wallet);
    return request<{ orderId: string; tokenIds: number[]; txHash: string; totalIdr: number; tokenAmount: number; paySymbol: StablecoinSymbol; isOnChain?: boolean }>(
      'POST',
      '/orders',
      body
    );
  },

  /** Komitmen identitas bytes32 untuk kontrak on-chain (NIK di-hash dengan salt rahasia server, tidak pernah on-chain). */
  getIdentityCommitments: (wallet: string, niks: string[]) =>
    request<{ commitments: string[] }>('POST', '/onchain/identity-commitments', { wallet, niks }),

  getQr: (tokenId: number) => request<{ code: string; expiresInMs: number }>('GET', `/passes/${tokenId}/qr`),

  transferPass: async (
    tokenId: number,
    body: { wallet: string; name: string; nik: string; price: number; precheck?: boolean; onChainTxHash?: string }
  ) => {
    await ensureDemoAuthIfNeeded(body.wallet);
    return request<{ ok: true; onchain?: boolean; chainTokenId?: number; commitment?: string; txHash?: string }>(
      'POST',
      `/passes/${tokenId}/transfer`,
      body
    );
  },

  /** Bursa jual-ulang resmi on-chain (listForResale / cancelResale / buyResale). */
  listPass: (tokenId: number, body: { wallet: string; priceIdr: number; precheck?: boolean; onChainTxHash?: string }) =>
    request<{ ok: true; chainTokenId?: number; priceUnits?: string; priceText?: string; pass?: SmartPass }>(
      'POST',
      `/passes/${tokenId}/list`,
      body
    ),

  unlistPass: (tokenId: number, body: { wallet: string; onChainTxHash: string }) =>
    request<{ ok: true }>('POST', `/passes/${tokenId}/unlist`, body),

  getResaleListings: () => request<{ listings: SmartPass[] }>('GET', '/resale/listings'),

  buyResalePass: (
    tokenId: number,
    body: { wallet: string; name: string; nik: string; precheck?: boolean; onChainTxHash?: string }
  ) =>
    request<{ ok: true; chainTokenId?: number; commitment?: string; priceUnits?: string; priceText?: string; txHash?: string }>(
      'POST',
      `/passes/${tokenId}/buy`,
      body
    ),

  verifyTicket: (code: string) =>
    request<{ found: boolean; pass?: SmartPass }>('GET', `/verify/${encodeURIComponent(code.trim() || '-')}`),

  scanGate: (body: { tokenId: number; code?: string; ktpNik?: string; precheck?: boolean; permit?: string; onChainTxHash?: string }) =>
    request<GateScanResult>('POST', '/gate/scan', body),

  submitReport: (report: Omit<ScalperReport, 'id' | 'reportedAt' | 'status'>) => request<{ id: string }>('POST', '/reports', report),

  faucet: async (wallet: string) => {
    await ensureDemoAuthIfNeeded(wallet);
    return request<{ ok: true }>('POST', `/wallets/${encodeURIComponent(wallet)}/faucet`);
  },

  reset: () => request<{ ok: true }>('POST', '/reset')
};
