/**
 * Integrasi on-chain TourPassNFTV2 (Polygon Amoy).
 *
 * Aktif hanya bila VITE_TOURPASS_MODE=onchain dan kedua alamat kontrak valid.
 * Tanpa itu, aplikasi tetap memakai simulasi SQLite seperti sebelumnya.
 *
 * Alur checkout on-chain:
 *   1. Baca slot kunjungan (harga & kapasitas ditetapkan admin di kontrak).
 *   2. approve() MockUSDC sebesar total persis (hanya jika allowance kurang).
 *   3. mintPasses() — kontrak menarik token dan mencetak 1–4 NFT.
 *   4. Tunggu receipt sukses, baca event PassMinted untuk token ID on-chain.
 * NIK tidak pernah dikirim ke blockchain; hanya komitmen bytes32 dari server.
 */
import {
  BrowserProvider,
  Contract,
  Interface,
  formatUnits,
  getAddress,
  isAddress,
  keccak256,
  solidityPacked,
  type Eip1193Provider
} from 'ethers';
import { POLYGON_AMOY, Web3ActionError, getInjectedProvider, switchToPolygonAmoy } from './web3';

export const AMOY_CHAIN_ID = BigInt(POLYGON_AMOY.chainId);
export const AMOY_EXPLORER = POLYGON_AMOY.explorerBaseUrl;
export const MOCK_USDC_SYMBOL = 'mUSDC';

const readAddress = (raw: unknown): string => {
  const value = String(raw ?? '').trim();
  return isAddress(value) ? getAddress(value) : '';
};

export const ONCHAIN_PASS_ADDRESS = readAddress(import.meta.env.VITE_TOURPASS_CONTRACT_ADDRESS);
export const ONCHAIN_MOCK_USDC_ADDRESS = readAddress(import.meta.env.VITE_TOURPASS_MOCK_USDC_ADDRESS);

export const ONCHAIN_ENABLED =
  import.meta.env.VITE_TOURPASS_MODE === 'onchain' && Boolean(ONCHAIN_PASS_ADDRESS && ONCHAIN_MOCK_USDC_ADDRESS);

export const PASS_ABI = [
  'event PassMinted(uint256 indexed tokenId, address indexed recipient, bytes32 indexed slotKey, uint256 price)',
  'function mintPasses(bytes32 slotKey,address[] recipients,bytes32[] identityCommitments,string[] metadataURIs) returns (uint256[])',
  'function ownerOf(uint256 tokenId) view returns (address)',
  'function getPass(uint256 tokenId) view returns (tuple(bytes32 slotKey,bytes32 identityCommitment,uint256 originalPrice,uint256 listPrice,uint64 redeemedAt,uint8 transferCount,bool redeemed,string metadataURI))',
  'function transferName(uint256 tokenId,address to,bytes32 newIdentityCommitment)',
  'function redeemTicket(uint256 tokenId,bytes32 expectedSlotKey)',
  'function listForResale(uint256 tokenId,uint256 askingPrice)',
  'function buyResale(uint256 tokenId,bytes32 buyerIdentityCommitment)',
  'function visitSlots(bytes32 slotKey) view returns (string destinationId,string visitDate,string slotTime,address paymentToken,uint256 price,uint256 capacity,uint256 minted,bool active)'
];

const ERC20_ABI = [
  'function approve(address spender,uint256 amount) returns (bool)',
  'function allowance(address owner,address spender) view returns (uint256)',
  'function balanceOf(address owner) view returns (uint256)',
  'function decimals() view returns (uint8)'
];

const passInterface = new Interface(PASS_ABI);

/** Kunci slot kunjungan — harus sama persis dengan blockchain/scripts/configure-slots.ts. */
export function makeSlotKey(destinationId: string, visitDate: string, slotTime: string): string {
  return keccak256(solidityPacked(['string', 'string', 'string'], [destinationId, visitDate, slotTime]));
}

const isUserRejected = (err: unknown): boolean => {
  const e = err as { code?: number | string; info?: { error?: { code?: number } }; message?: string };
  if (e?.code === 4001 || e?.code === 'ACTION_REJECTED' || e?.info?.error?.code === 4001) return true;
  const msg = String(e?.message || '').toLowerCase();
  return msg.includes('user rejected') || msg.includes('user denied');
};

/** Ambil alasan revert dari kontrak (mis. "Visit slot sold out") bila tersedia. */
const revertReason = (err: unknown): string | null => {
  const e = err as { reason?: string; shortMessage?: string; info?: { error?: { message?: string } } };
  return e?.reason || e?.info?.error?.message || e?.shortMessage || null;
};

const REVERT_MESSAGES: Record<string, string> = {
  'Visit slot inactive': 'Sesi kunjungan ini belum dibuka di smart contract. Admin perlu menjalankan skrip configure-slots.',
  'Visit slot sold out': 'Kuota on-chain untuk sesi ini sudah habis.',
  'Identity already has pass for this slot': 'Salah satu NIK sudah memegang tiket on-chain untuk sesi ini.',
  'Order must contain 1-4 tickets': 'Pesanan harus berisi 1 sampai 4 tiket.'
};

const toWeb3Error = (err: unknown, fallback: string): Web3ActionError => {
  if (err instanceof Web3ActionError) return err;
  if (isUserRejected(err)) {
    return new Web3ActionError('USER_REJECTED', 'Transaksi ditolak di MetaMask. Pesanan dibatalkan dan saldo tidak terpotong.');
  }
  const reason = revertReason(err);
  if (reason) {
    const known = Object.keys(REVERT_MESSAGES).find((k) => reason.includes(k));
    return new Web3ActionError('TX_FAILED', known ? REVERT_MESSAGES[known] : `${fallback} (${reason})`);
  }
  return new Web3ActionError('TX_FAILED', fallback);
};

async function connectedContracts() {
  if (!ONCHAIN_ENABLED) throw new Web3ActionError('TX_FAILED', 'Mode on-chain belum dikonfigurasi.');
  const injected = getInjectedProvider();
  if (!injected) throw new Web3ActionError('NO_WALLET', 'MetaMask tidak ditemukan di browser ini.');

  let provider = new BrowserProvider(injected as unknown as Eip1193Provider);
  if ((await provider.getNetwork()).chainId !== AMOY_CHAIN_ID) {
    await switchToPolygonAmoy();
    provider = new BrowserProvider(injected as unknown as Eip1193Provider);
    if ((await provider.getNetwork()).chainId !== AMOY_CHAIN_ID) {
      throw new Web3ActionError('WRONG_NETWORK', 'Pilih jaringan Polygon Amoy (Chain ID 80002) di MetaMask.');
    }
  }
  const signer = await provider.getSigner();
  return {
    provider,
    signer,
    pass: new Contract(ONCHAIN_PASS_ADDRESS, PASS_ABI, signer),
    token: new Contract(ONCHAIN_MOCK_USDC_ADDRESS, ERC20_ABI, signer)
  };
}

export interface OnchainQuote {
  slotKey: string;
  active: boolean;
  remaining: number;
  decimals: number;
  unitPrice: bigint;
  total: bigint;
  balance: bigint;
  allowance: bigint;
  totalText: string;
  balanceText: string;
}

/** Baca harga slot, saldo dan allowance mUSDC pembeli langsung dari kontrak. */
export async function getOnchainQuote(input: {
  account: string;
  destinationId: string;
  visitDate: string;
  slotTime: string;
  ticketCount: number;
}): Promise<OnchainQuote> {
  try {
    const { pass, token } = await connectedContracts();
    const slotKey = makeSlotKey(input.destinationId, input.visitDate, input.slotTime);
    const [slot, decimalsRaw, balance, allowance] = await Promise.all([
      pass.visitSlots(slotKey),
      token.decimals(),
      token.balanceOf(input.account),
      token.allowance(input.account, ONCHAIN_PASS_ADDRESS)
    ]);
    const decimals = Number(decimalsRaw);
    const unitPrice = BigInt(slot.price);
    const total = unitPrice * BigInt(input.ticketCount);
    const fmt = (v: bigint) => `${Number(formatUnits(v, decimals)).toLocaleString('id-ID', { maximumFractionDigits: 2 })} ${MOCK_USDC_SYMBOL}`;
    return {
      slotKey,
      active: Boolean(slot.active) && unitPrice > 0n,
      remaining: Number(BigInt(slot.capacity) - BigInt(slot.minted)),
      decimals,
      unitPrice,
      total,
      balance: BigInt(balance),
      allowance: BigInt(allowance),
      totalText: fmt(total),
      balanceText: fmt(BigInt(balance))
    };
  } catch (err) {
    throw toWeb3Error(err, 'Gagal membaca data kontrak TourPass dari Polygon Amoy.');
  }
}

export interface OnchainMintResult {
  txHash: string;
  blockNumber: number;
  chainTokenIds: number[];
  approveTxHash?: string;
  paidText: string;
}

/**
 * Bayar dengan mUSDC lalu cetak tiket ERC-721 di Polygon Amoy.
 * Tiket hanya dianggap terbit setelah receipt mintPasses berstatus sukses.
 */
export async function mintTourPassOrder(input: {
  account: string;
  destinationId: string;
  visitDate: string;
  slotTime: string;
  identityCommitments: string[];
  metadataURIs: string[];
  onPhase?: (phase: 'approving' | 'minting') => void;
}): Promise<OnchainMintResult> {
  const count = input.identityCommitments.length;
  if (count < 1 || count > 4) throw new Web3ActionError('TX_FAILED', 'Pesanan harus berisi 1 sampai 4 tiket.');
  if (input.metadataURIs.length !== count) throw new Web3ActionError('TX_FAILED', 'Data metadata tiket tidak lengkap.');

  const quote = await getOnchainQuote({ ...input, ticketCount: count });
  if (!quote.active) throw new Web3ActionError('TX_FAILED', REVERT_MESSAGES['Visit slot inactive']);
  if (quote.remaining < count) throw new Web3ActionError('TX_FAILED', REVERT_MESSAGES['Visit slot sold out']);
  if (quote.balance < quote.total) {
    throw new Web3ActionError(
      'TX_FAILED',
      `Saldo ${MOCK_USDC_SYMBOL} di dompet tidak cukup. Butuh ${quote.totalText}, saldo ${quote.balanceText}. Minta admin mengirim token uji lewat skrip faucet.`
    );
  }

  const { signer, pass, token } = await connectedContracts();
  const recipient = await signer.getAddress();

  let approveTxHash: string | undefined;
  input.onPhase?.('approving');
  if (quote.allowance < quote.total) {
    try {
      const approveTx = await token.approve(ONCHAIN_PASS_ADDRESS, quote.total);
      approveTxHash = approveTx.hash as string;
      const approveReceipt = await approveTx.wait();
      if (!approveReceipt || approveReceipt.status !== 1) throw new Error('approve reverted');
    } catch (err) {
      throw toWeb3Error(err, `Approval ${MOCK_USDC_SYMBOL} gagal.`);
    }
  }

  input.onPhase?.('minting');
  try {
    const tx = await pass.mintPasses(
      quote.slotKey,
      Array.from({ length: count }, () => recipient),
      input.identityCommitments,
      input.metadataURIs
    );
    const receipt = await tx.wait();
    if (!receipt || receipt.status !== 1) {
      throw new Web3ActionError('TX_FAILED', 'Transaksi mintPasses REVERTED di Polygon Amoy. Tiket tidak diterbitkan.');
    }
    const chainTokenIds: number[] = [];
    for (const log of receipt.logs) {
      if (log.address.toLowerCase() !== ONCHAIN_PASS_ADDRESS.toLowerCase()) continue;
      const parsed = passInterface.parseLog({ topics: [...log.topics], data: log.data });
      if (parsed?.name === 'PassMinted') chainTokenIds.push(Number(parsed.args.tokenId));
    }
    if (chainTokenIds.length !== count) {
      throw new Web3ActionError('TX_FAILED', 'Receipt mint tidak memuat event PassMinted yang lengkap.');
    }
    return { txHash: tx.hash, blockNumber: receipt.blockNumber, chainTokenIds, approveTxHash, paidText: quote.totalText };
  } catch (err) {
    throw toWeb3Error(err, 'Pencetakan tiket on-chain gagal.');
  }
}

/** Metadata ringkas tanpa data pribadi (tanpa NIK/nama), disimpan sebagai data URI. */
export function buildPassMetadataURI(input: { destinationId: string; destinationName: string; visitDate: string; slotTime: string; index: number }) {
  const json = JSON.stringify({
    name: `TourPass ${input.destinationName}`,
    description: `Tiket masuk resmi ${input.destinationName} · ${input.visitDate} ${input.slotTime} · pengunjung #${input.index + 1}`,
    attributes: [
      { trait_type: 'destination', value: input.destinationId },
      { trait_type: 'visitDate', value: input.visitDate },
      { trait_type: 'slotTime', value: input.slotTime }
    ]
  });
  const base64 = btoa(String.fromCharCode(...new TextEncoder().encode(json)));
  return `data:application/json;base64,${base64}`;
}

export function polygonAmoyTxUrl(hash: string) {
  return `${AMOY_EXPLORER}/tx/${hash}`;
}
