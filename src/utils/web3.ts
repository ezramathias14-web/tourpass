export const POLYGON_AMOY = {
  chainId: 80002,
  chainHex: '0x13882',
  name: 'Polygon Amoy Testnet',
  rpcUrl: 'https://rpc-amoy.polygon.technology',
  explorerBaseUrl: 'https://amoy.polygonscan.com',
  currencyName: 'POL',
  currencySymbol: 'POL',
  decimals: 18
} as const;

export const DEPLOYED_CONTRACT_ADDRESS: string = (() => {
  const raw = import.meta.env.VITE_TOURPASS_CONTRACT_ADDRESS || '';
  return /^0x[a-fA-F0-9]{40}$/.test(raw.trim()) ? raw.trim() : '';
})();

export const IS_CONTRACT_DEPLOYED = Boolean(DEPLOYED_CONTRACT_ADDRESS);

export class Web3ActionError extends Error {
  constructor(
    public code: 'NO_WALLET' | 'USER_REJECTED' | 'WRONG_NETWORK' | 'TX_FAILED' | 'RPC_ERROR',
    message: string
  ) {
    super(message);
  }
}

interface Eip1193Provider {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
  on?: (event: string, listener: (...args: unknown[]) => void) => void;
  removeListener?: (event: string, listener: (...args: unknown[]) => void) => void;
}

export const getInjectedProvider = (): Eip1193Provider | null => {
  if (typeof window === 'undefined') return null;
  const eth = (window as unknown as { ethereum?: Eip1193Provider }).ethereum;
  return eth ?? null;
};

export const hasInjectedWallet = () => Boolean(getInjectedProvider());

const isUserRejectedError = (err: unknown): boolean => {
  const e = err as { code?: number | string; message?: string };
  if (e?.code === 4001 || e?.code === 'ACTION_REJECTED') return true;
  const msg = String(e?.message || '').toLowerCase();
  return msg.includes('user rejected') || msg.includes('user denied') || msg.includes('rejected the request');
};

async function rpcCall<T>(method: string, params: unknown[] = []): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 7000);
  try {
    const res = await fetch(POLYGON_AMOY.rpcUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: Date.now(), method, params }),
      signal: ctrl.signal
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as { result?: T; error?: { message?: string } };
    if (data.error) throw new Error(data.error.message || 'RPC error');
    return data.result as T;
  } finally {
    clearTimeout(timer);
  }
}

export const fetchNativePolBalance = async (address: string): Promise<number> => {
  if (!/^0x[a-fA-F0-9]{40}$/.test(address)) return 0;
  try {
    const hexWei = await rpcCall<string>('eth_getBalance', [address, 'latest']);
    const wei = BigInt(hexWei || '0x0');
    return Number(wei) / 1e18;
  } catch {
    return 0;
  }
};

export const switchToPolygonAmoy = async (): Promise<void> => {
  const provider = getInjectedProvider();
  if (!provider) {
    throw new Web3ActionError('NO_WALLET', 'Dompet Web3 (MetaMask/Rabby) tidak terdeteksi di browser.');
  }
  try {
    await provider.request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: POLYGON_AMOY.chainHex }]
    });
  } catch (err) {
    if (isUserRejectedError(err)) {
      throw new Web3ActionError('USER_REJECTED', 'Permintaan pindah jaringan ke Polygon Amoy ditolak di dompet.');
    }
    const e = err as { code?: number };
    if (e?.code === 4902) {
      try {
        await provider.request({
          method: 'wallet_addEthereumChain',
          params: [
            {
              chainId: POLYGON_AMOY.chainHex,
              chainName: POLYGON_AMOY.name,
              rpcUrls: [POLYGON_AMOY.rpcUrl],
              blockExplorerUrls: [POLYGON_AMOY.explorerBaseUrl],
              nativeCurrency: {
                name: POLYGON_AMOY.currencyName,
                symbol: POLYGON_AMOY.currencySymbol,
                decimals: POLYGON_AMOY.decimals
              }
            }
          ]
        });
      } catch (addErr) {
        if (isUserRejectedError(addErr)) {
          throw new Web3ActionError('USER_REJECTED', 'Penambahan jaringan Polygon Amoy ditolak di dompet.');
        }
        throw new Web3ActionError('WRONG_NETWORK', 'Gagal menambahkan jaringan Polygon Amoy ke dompet.');
      }
      return;
    }
    throw new Web3ActionError('WRONG_NETWORK', 'Gagal berpindah ke jaringan Polygon Amoy (Chain ID 80002).');
  }
};

export const connectInjectedWallet = async (): Promise<{
  address: string;
  chainIdHex: string;
  polBalance: number;
}> => {
  const provider = getInjectedProvider();
  if (!provider) {
    throw new Web3ActionError(
      'NO_WALLET',
      'Ekstensi MetaMask / Wallet EVM tidak terpasang di browser ini. Anda tetap dapat memakai Dompet Demo (Simulasi).'
    );
  }
  let accounts: string[] = [];
  try {
    accounts = (await provider.request({ method: 'eth_requestAccounts' })) as string[];
  } catch (err) {
    if (isUserRejectedError(err)) {
      throw new Web3ActionError('USER_REJECTED', 'Permintaan koneksi dompet ditolak di MetaMask.');
    }
    throw new Web3ActionError('TX_FAILED', 'Gagal membaca akun dari dompet browser.');
  }
  const address = accounts?.[0];
  if (!address || !/^0x[a-fA-F0-9]{40}$/.test(address)) {
    throw new Web3ActionError('TX_FAILED', 'Tidak ada alamat dompet aktif yang dipilih.');
  }

  let chainIdHex = String(await provider.request({ method: 'eth_chainId' }));
  if (chainIdHex.toLowerCase() !== POLYGON_AMOY.chainHex) {
    await switchToPolygonAmoy();
    chainIdHex = String(await provider.request({ method: 'eth_chainId' }));
  }

  const polBalance = await fetchNativePolBalance(address);
  return { address, chainIdHex, polBalance };
};

export interface AmoyRpcStatus {
  online: boolean;
  blockNumber?: number;
  gasGwei?: string;
  error?: string;
}

export const fetchAmoyRpcStatus = async (): Promise<AmoyRpcStatus> => {
  try {
    const [blockHex, gasHex] = await Promise.all([
      rpcCall<string>('eth_blockNumber'),
      rpcCall<string>('eth_gasPrice')
    ]);
    const blockNumber = Number.parseInt(blockHex, 16);
    const gasGwei = (Number(BigInt(gasHex || '0x0')) / 1e9).toFixed(1);
    return { online: true, blockNumber, gasGwei };
  } catch {
    return { online: false, error: 'RPC Polygon Amoy tidak terjangkau saat ini' };
  }
};

export interface TxRpcVerification {
  status: 'confirmed' | 'reverted' | 'pending' | 'not_found' | 'rpc_error';
  blockNumber?: number;
  message: string;
}

export const verifyTxOnPolygonAmoy = async (txHash: string): Promise<TxRpcVerification> => {
  if (!/^0x[a-fA-F0-9]{64}$/.test(txHash)) {
    return { status: 'not_found', message: 'Format hash transaksi tidak valid (bukan 32-byte txHash).' };
  }
  try {
    const tx = await rpcCall<{ hash: string; blockNumber: string | null } | null>('eth_getTransactionByHash', [txHash]);
    if (!tx) {
      return {
        status: 'not_found',
        message: 'Tidak ditemukan di RPC Polygon Amoy (hash simulasi lokal — belum di-broadcast on-chain).'
      };
    }
    if (!tx.blockNumber) {
      return { status: 'pending', message: 'Transaksi ditemukan di mempool Polygon Amoy dan sedang menunggu konfirmasi blok.' };
    }
    const receipt = await rpcCall<{ status?: string; blockNumber?: string } | null>('eth_getTransactionReceipt', [txHash]);
    const blockNumber = Number.parseInt(tx.blockNumber, 16);
    if (receipt?.status === '0x0') {
      return { status: 'reverted', blockNumber, message: `Transaksi REVERTED di blok #${blockNumber} Polygon Amoy.` };
    }
    return {
      status: 'confirmed',
      blockNumber,
      message: `Terverifikasi ON-CHAIN di Polygon Amoy (Blok #${blockNumber.toLocaleString('id-ID')}).`
    };
  } catch {
    return { status: 'rpc_error', message: 'Gagal menghubungi RPC Polygon Amoy untuk verifikasi.' };
  }
};

const toUtf8Hex = (text: string): string => {
  const bytes = new TextEncoder().encode(text);
  return '0x' + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
};

export interface WalletAuthResult {
  isOnChain: boolean;
  txHash?: string;
  blockNumber?: number;
  signature?: string;
}

/** Meminta tanda tangan EIP-191 di MetaMask untuk membuktikan kepemilikan alamat dompet ke server. */
export const signAuthChallengeWithWallet = async (account: string, message: string): Promise<string> => {
  const provider = getInjectedProvider();
  if (!provider) {
    throw new Web3ActionError('NO_WALLET', 'Ekstensi dompet browser tidak terdeteksi.');
  }
  try {
    return (await provider.request({
      method: 'personal_sign',
      params: [toUtf8Hex(message), account]
    })) as string;
  } catch (err) {
    if (isUserRejectedError(err)) {
      throw new Web3ActionError(
        'USER_REJECTED',
        'Tanda tangan verifikasi kepemilikan dompet ditolak di MetaMask. Koneksi dibatalkan.'
      );
    }
    throw new Web3ActionError('TX_FAILED', 'Gagal menandatangani pesan verifikasi kepemilikan dompet.');
  }
};

/**
 * Saat dompet EVM (MetaMask) aktif:
 * - Jika kontrak TourPassNFT ter-deploy (VITE_TOURPASS_CONTRACT_ADDRESS), kirim transaksi ke Polygon Amoy.
 * - Jika kontrak belum di-deploy, minta tanda tangan otorisasi EIP-191 (`personal_sign`) di MetaMask.
 * Bila pengguna menekan Tolak/Batal di dompet, melempar Web3ActionError('USER_REJECTED').
 */
export const authorizeCheckoutWithWallet = async (params: {
  account: string;
  destId: string;
  destName: string;
  visitDate: string;
  ticketCount: number;
  payCoin: string;
  tokenAmountText: string;
  totalIdr: number;
}): Promise<WalletAuthResult> => {
  const provider = getInjectedProvider();
  if (!provider) {
    throw new Web3ActionError('NO_WALLET', 'Koneksi dompet MetaMask terputus.');
  }

  const chainHex = String(await provider.request({ method: 'eth_chainId' }));
  if (chainHex.toLowerCase() !== POLYGON_AMOY.chainHex) {
    await switchToPolygonAmoy();
  }

  if (IS_CONTRACT_DEPLOYED) {
    try {
      const txHash = (await provider.request({
        method: 'eth_sendTransaction',
        params: [
          {
            from: params.account,
            to: DEPLOYED_CONTRACT_ADDRESS,
            value: '0x0',
            data: toUtf8Hex(
              `TOURPASS:${params.destId}:${params.visitDate}:${params.ticketCount}:${params.payCoin}`
            )
          }
        ]
      })) as string;
      const receipt = await rpcCall<{ blockNumber?: string } | null>('eth_getTransactionReceipt', [txHash]).catch(() => null);
      const blockNumber = receipt?.blockNumber ? Number.parseInt(receipt.blockNumber, 16) : undefined;
      return { isOnChain: true, txHash, blockNumber };
    } catch (err) {
      if (isUserRejectedError(err)) {
        throw new Web3ActionError(
          'USER_REJECTED',
          'Permintaan transaksi ditolak melalui dompet (MetaMask). Pesanan dibatalkan dan saldo tidak terpotong.'
        );
      }
      const msg = (err as { message?: string })?.message || 'Transaksi on-chain gagal dikirim.';
      throw new Web3ActionError('TX_FAILED', msg);
    }
  }

  // Kontrak testnet belum di-deploy: lakukan personal_sign otorisasi pesanan di MetaMask
  const message = [
    'TourPass Nusantara — Konfirmasi Pemesanan Tiket',
    `Destinasi: ${params.destName}`,
    `Tanggal: ${params.visitDate} (${params.ticketCount} tiket)`,
    `Nominal: ${params.tokenAmountText} (~Rp ${params.totalIdr.toLocaleString('id-ID')})`,
    `Jaringan: ${POLYGON_AMOY.name} (Chain ID ${POLYGON_AMOY.chainId})`,
    `Waktu: ${new Date().toISOString()}`
  ].join('\n');

  try {
    const signature = (await provider.request({
      method: 'personal_sign',
      params: [toUtf8Hex(message), params.account]
    })) as string;
    return { isOnChain: false, signature };
  } catch (err) {
    if (isUserRejectedError(err)) {
      throw new Web3ActionError(
        'USER_REJECTED',
        'Permintaan tanda tangan transaksi ditolak melalui dompet (MetaMask). Pesanan dibatalkan dan saldo tidak terpotong.'
      );
    }
    throw new Web3ActionError('TX_FAILED', 'Gagal mendapatkan otorisasi tanda tangan dari dompet.');
  }
};
