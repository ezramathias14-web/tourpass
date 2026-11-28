/**
 * Stablecoin yang diterima untuk pembayaran tiket (Polygon Amoy, simulasi).
 * Harga tiket tetap ditetapkan dalam Rupiah; jumlah token dihitung dari kurs di bawah.
 */
export type StablecoinSymbol = 'IDRX' | 'USDC' | 'USDT';

export interface Stablecoin {
  symbol: StablecoinSymbol;
  name: string;
  peg: string;
  address: string;
  decimals: number;
  idrPerToken: number; // Kurs simulasi: berapa Rupiah per 1 token
  badgeClass: string;
}

export const STABLECOINS: Stablecoin[] = [
  {
    symbol: 'IDRX',
    name: 'IDRX',
    peg: '1 IDRX = Rp 1',
    address: '0x18Bc5bcC660cf2B9cE3cd51a404aFe1a0cBD3C22',
    decimals: 2,
    idrPerToken: 1,
    badgeClass: 'bg-red-700'
  },
  {
    symbol: 'USDC',
    name: 'USD Coin',
    peg: '1 USDC = US$ 1',
    address: '0x41E94Eb019C0762f9Bfcf9Fb1E58725BfB0e7582',
    decimals: 6,
    idrPerToken: 16250,
    badgeClass: 'bg-blue-600'
  },
  {
    symbol: 'USDT',
    name: 'Tether USD',
    peg: '1 USDT = US$ 1',
    address: '0x1fdE0eCc619726f4cD597887C9F3b4c8740e19e2',
    decimals: 6,
    idrPerToken: 16250,
    badgeClass: 'bg-emerald-600'
  }
];

export type StableBalances = Record<StablecoinSymbol, number>;

export const INITIAL_STABLE_BALANCES: StableBalances = {
  IDRX: 450000,
  USDC: 120,
  USDT: 75
};

// Saldo uji yang ditambahkan tombol faucet
export const FAUCET_AMOUNTS: StableBalances = {
  IDRX: 500000,
  USDC: 50,
  USDT: 50
};

export const getStablecoin = (symbol: StablecoinSymbol) =>
  STABLECOINS.find((c) => c.symbol === symbol) || STABLECOINS[0];

/** Konversi Rupiah ke jumlah token, dibulatkan ke atas 2 desimal agar pembayaran tidak kurang. */
export const idrToToken = (idr: number, coin: Stablecoin) =>
  Math.ceil((idr / coin.idrPerToken) * 100) / 100;

export const formatToken = (amount: number, symbol: StablecoinSymbol) =>
  `${amount.toLocaleString('id-ID', { minimumFractionDigits: symbol === 'IDRX' ? 0 : 2, maximumFractionDigits: 2 })} ${symbol}`;
