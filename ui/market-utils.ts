export type Translate = (en: string, az: string) => string;

export const ASSET_NAMES: Record<string, string> = {
  BTC: 'Bitcoin', ETH: 'Ethereum', SOL: 'Solana', BNB: 'BNB', XRP: 'XRP',
  DOGE: 'Dogecoin', ADA: 'Cardano', AVAX: 'Avalanche', LINK: 'Chainlink',
  DOT: 'Polkadot', LTC: 'Litecoin', TRX: 'TRON', TON: 'Toncoin', SUI: 'Sui',
  NEAR: 'NEAR Protocol', APT: 'Aptos', ARB: 'Arbitrum', OP: 'Optimism',
  ATOM: 'Cosmos', UNI: 'Uniswap', AAVE: 'Aave', FIL: 'Filecoin',
  ICP: 'Internet Computer', INJ: 'Injective', SEI: 'Sei', TIA: 'Celestia',
  HBAR: 'Hedera', XLM: 'Stellar', BCH: 'Bitcoin Cash', PEPE: 'Pepe',
  SHIB: 'Shiba Inu', RENDER: 'Render', FET: 'Artificial Superintelligence',
  POL: 'Polygon', ETC: 'Ethereum Classic', ALGO: 'Algorand', WLD: 'Worldcoin',
  ONDO: 'Ondo', JUP: 'Jupiter', PYTH: 'Pyth Network'
};

export function baseOf(symbol: string): string {
  return symbol.endsWith('USDT') ? symbol.slice(0, -4) : symbol;
}

export function displayName(symbol: string): string {
  return ASSET_NAMES[baseOf(symbol)] ?? baseOf(symbol);
}

export function calculateRiskReward(entry: number, stop: number, target: number, side: 'LONG' | 'SHORT'): {
  valid: boolean;
  riskPerUnit: number;
  rewardPerUnit: number;
  ratio: number;
} {
  if (!Number.isFinite(entry) || !Number.isFinite(stop) || !Number.isFinite(target) || entry <= 0 || stop <= 0 || target <= 0) {
    return { valid: false, riskPerUnit: 0, rewardPerUnit: 0, ratio: 0 };
  }
  const sign = side === 'LONG' ? 1 : -1;
  const risk = sign * (entry - stop);
  const reward = sign * (target - entry);
  if (risk <= 0 || reward <= 0) {
    return { valid: false, riskPerUnit: 0, rewardPerUnit: 0, ratio: 0 };
  }
  return {
    valid: true,
    riskPerUnit: risk,
    rewardPerUnit: reward,
    ratio: reward / risk
  };
}

export type CommandItem = {
  id: string;
  label: string;
  category: string;
  keywords: string;
  hash: string;
};

export function filterCommandItems(items: CommandItem[], query: string, limit = 14): CommandItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return items.slice(0, limit);
  return items
    .filter(item =>
      item.label.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q) ||
      item.keywords.toLowerCase().includes(q)
    )
    .slice(0, limit);
}
