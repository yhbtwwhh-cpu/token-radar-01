// Farm planning: concrete action sequences keyed by macro-sector and by the routed chain's gas tier.
//
// The snapshot records no points programme, quest or official task. Every plan is therefore a strategy
// template, and exactly one step says so in plain words. Costs are planning assumptions, not quotes:
// Ethereum L1 $12.00 per on-chain action; Arbitrum/Optimism/Base/Polygon $0.40; BSC/Avalanche/other EVM
// L1 $0.15; Solana $0.03; a chain outside the table is planned at the $0.40 mid tier. A plan routes
// through the cheapest tier among the chains the protocol lists, keeping the protocol's own order on a
// tie (recommendedChainFor). Every step string names the action, its gas in USD, its minutes and any
// capital it needs.

/** The six macro-sectors the model uses. Category enters the model only through these. */
export const SECTORS = [
  'Liquidity & DEX',
  'Credit & Lending',
  'Yield & Asset Mgmt',
  'Staking & Restaking',
  'Infra & Bridge',
  'Other',
] as const;

export type Sector = (typeof SECTORS)[number];

/** The explicit category-to-sector table. A category the table does not name is Other. */
const SECTOR_BY_CATEGORY: Record<string, Sector> = {
  'Dexs': 'Liquidity & DEX',
  'DOR': 'Liquidity & DEX',
  'Liquidity Manager': 'Liquidity & DEX',
  'OTC Marketplace': 'Liquidity & DEX',
  'NFT Marketplace': 'Liquidity & DEX',
  'Lending': 'Credit & Lending',
  'Uncollateralized Lending': 'Credit & Lending',
  'CDP': 'Credit & Lending',
  'CDP Manager': 'Credit & Lending',
  'Collateral Management': 'Credit & Lending',
  'Collateral Markets': 'Credit & Lending',
  'Stablecoin Issuer': 'Credit & Lending',
  'Dual-Token Stablecoin': 'Credit & Lending',
  'Algo-Stables': 'Credit & Lending',
  'Reserve Currency': 'Credit & Lending',
  'CeDeFi': 'Credit & Lending',
  'Synthetics': 'Credit & Lending',
  'Derivatives': 'Credit & Lending',
  'Options': 'Credit & Lending',
  'Interest Rate Derivatives': 'Credit & Lending',
  'Prediction Market': 'Credit & Lending',
  'Yield': 'Yield & Asset Mgmt',
  'Yield Aggregator': 'Yield & Asset Mgmt',
  'RWA': 'Yield & Asset Mgmt',
  'Basis Trading': 'Yield & Asset Mgmt',
  'Indexes': 'Yield & Asset Mgmt',
  'Farm': 'Yield & Asset Mgmt',
  'Onchain Capital Allocator': 'Yield & Asset Mgmt',
  'Risk Curators': 'Yield & Asset Mgmt',
  'Leveraged Farming': 'Yield & Asset Mgmt',
  'Options Vault': 'Yield & Asset Mgmt',
  'Insurance': 'Yield & Asset Mgmt',
  'Liquid Staking': 'Staking & Restaking',
  'Liquid Restaking': 'Staking & Restaking',
  'Staking Pool': 'Staking & Restaking',
  'Restaking': 'Staking & Restaking',
  'Restaked BTC': 'Staking & Restaking',
  'Anchor BTC': 'Staking & Restaking',
  'Decentralized BTC': 'Staking & Restaking',
  'Bridge': 'Infra & Bridge',
  'Canonical Bridge': 'Infra & Bridge',
  'Cross Chain Bridge': 'Infra & Bridge',
  'Chain': 'Infra & Bridge',
  'Launchpad': 'Infra & Bridge',
  'Governance Incentives': 'Infra & Bridge',
  'Token Locker': 'Infra & Bridge',
  'Payments': 'Infra & Bridge',
  'Privacy': 'Infra & Bridge',
  'AI Agents': 'Infra & Bridge',
  'Decentralized AI': 'Infra & Bridge',
  'Crypto Card Issuer': 'Infra & Bridge',
  'CEX': 'Other',
  'Stablecoin Wrapper': 'Other',
};

/** A category's sector; null or an unlisted category is Other. */
export function sectorOf(category: string | null): Sector {
  if (category === null) return 'Other';
  return SECTOR_BY_CATEGORY[category] ?? 'Other';
}

/** The four gas tiers plus the mid fallback. Values are USD per on-chain action. */
export type GasTierKey = 'ethereum' | 'l2' | 'evm-l1' | 'solana' | 'mid';

export interface GasTier {
  key: GasTierKey;
  label: string;
  gas_usd: number;
}

const GAS: Record<GasTierKey, number> = {
  ethereum: 12,
  l2: 0.4,
  'evm-l1': 0.15,
  solana: 0.03,
  mid: 0.4,
};

const L2 = new Set([
  'Arbitrum', 'Arbitrum Nova', 'Optimism', 'Base', 'Polygon', 'Polygon zkEVM', 'Linea', 'Scroll',
  'zkSync Era', 'ZKsync', 'Mantle', 'Blast', 'Mode', 'Metis', 'Unichain', 'Ink', 'World Chain',
  'opBNB', 'Bob', 'ZKFair', 'Manta', 'Immutable zkEVM', 'ApeChain', 'Soneium', 'Swellchain',
]);

const EVM_L1 = new Set([
  'Binance', 'BSC', 'BNB Chain', 'Avalanche', 'Fantom', 'Sonic', 'Gnosis', 'Celo', 'Moonbeam',
  'Moonriver', 'Aurora', 'Cronos', 'Kava', 'Harmony', 'Klaytn', 'Kaia', 'Telos', 'Evmos',
  'PulseChain', 'Oasis', 'Heco', 'OKExChain', 'Tomochain', 'Wanchain', 'Fuse', 'Dogechain',
]);

/** The planning gas tier for a chain name; a chain outside the table uses the mid tier. */
export function gasTierFor(chain: string): GasTier {
  if (chain === 'Ethereum') return { key: 'ethereum', label: 'Ethereum L1', gas_usd: GAS.ethereum };
  if (L2.has(chain)) return { key: 'l2', label: 'L2 (Arbitrum/Optimism/Base/Polygon)', gas_usd: GAS.l2 };
  if (EVM_L1.has(chain)) return { key: 'evm-l1', label: 'EVM L1 (BSC/Avalanche and peers)', gas_usd: GAS['evm-l1'] };
  if (chain === 'Solana') return { key: 'solana', label: 'Solana', gas_usd: GAS.solana };
  return { key: 'mid', label: 'mid-tier (chain not in the gas table)', gas_usd: GAS.mid };
}

/**
 * The chain a plan routes through: the lowest gas tier among the chains the protocol lists, and the
 * protocol's own order when tiers tie. An empty list has no route of its own, so it keeps the mid tier.
 */
export function recommendedChainFor(chains: string[]): { chain: string; tier: GasTier } {
  let best: { chain: string; tier: GasTier } | null = null;
  for (const chain of chains) {
    const tier = gasTierFor(chain);
    if (best === null || tier.gas_usd < best.tier.gas_usd) best = { chain, tier };
  }
  return best ?? { chain: 'an unnamed chain', tier: gasTierFor('an unnamed chain') };
}

/** One action before its cost and time are written out. */
interface DraftStep {
  action: string;
  gas_actions: number;
  minutes: number;
  capital: string;
}

/** A finished farm step: one string that carries the action, gas, minutes and capital. */
export interface FarmStep {
  text: string;
  gas_actions: number;
  gas_usd: number;
  minutes: number;
}

/** A protocol's whole plan and the figures the EV block needs. */
export interface FarmPlan {
  sector: Sector;
  primary_chain: string;
  gas_tier: GasTier;
  steps: FarmStep[];
  action_count: number;
}

/** The stablecoin capital a plan's deposit steps name, as a planning range. */
const CAPITAL = '≈$100–$1,000 of stablecoin';

/** One draft action list per sector. Gas-action counts are the plan's on-chain action total. */
function draftsFor(sector: Sector, name: string, chain: string, secondChain: string | null): DraftStep[] {
  if (sector === 'Liquidity & DEX') {
    return [
      { action: `Swap a small amount of ${chain}'s native asset into a stablecoin on ${name} (approve plus swap).`, gas_actions: 2, minutes: 8, capital: CAPITAL },
      { action: `Swap half of that stablecoin back into the native asset on ${name} so both directions of the pool record volume.`, gas_actions: 2, minutes: 6, capital: 'no new capital' },
      { action: `Add a tight-range liquidity position in ${name}'s main pool.`, gas_actions: 2, minutes: 12, capital: CAPITAL },
      { action: `Leave the liquidity position open for seven days so it is present in more than one weekly snapshot.`, gas_actions: 0, minutes: 1, capital: 'the position stays at risk' },
      { action: `Remove half of the liquidity and re-add it at the new price on ${name}.`, gas_actions: 2, minutes: 10, capital: 'no new capital' },
      { action: `Claim any trading fees ${name} reports for the position.`, gas_actions: 1, minutes: 4, capital: 'no new capital' },
    ];
  }
  if (sector === 'Credit & Lending') {
    return [
      { action: `Supply a stablecoin to ${name} on ${chain} as collateral (approve plus supply).`, gas_actions: 2, minutes: 10, capital: CAPITAL },
      { action: `Borrow a small amount against the supplied collateral on ${name}, keeping the loan well under the limit.`, gas_actions: 1, minutes: 8, capital: 'borrow ≤30% of the supply' },
      { action: `Repay part of the borrow after three days.`, gas_actions: 2, minutes: 8, capital: 'the borrowed asset' },
      { action: `Supply the repaid funds again on ${name} so the position shows a second deposit.`, gas_actions: 1, minutes: 6, capital: 'no new capital' },
      { action: `Withdraw a small share of the supply and leave the rest open.`, gas_actions: 1, minutes: 6, capital: 'no new capital' },
    ];
  }
  if (sector === 'Yield & Asset Mgmt') {
    return [
      { action: `Deposit a stablecoin into ${name}'s main vault on ${chain} (approve plus deposit).`, gas_actions: 2, minutes: 10, capital: CAPITAL },
      { action: `Hold the vault shares for seven days so the position is counted in a second weekly snapshot.`, gas_actions: 0, minutes: 1, capital: 'the position stays at risk' },
      { action: `Harvest or compound the yield ${name} reports for the position.`, gas_actions: 1, minutes: 5, capital: 'no new capital' },
      { action: `Add a second, smaller deposit in a different asset that ${name} accepts.`, gas_actions: 2, minutes: 9, capital: '≈$100 of a second asset' },
      { action: `Withdraw a small share to test the exit, then keep the rest in the vault.`, gas_actions: 1, minutes: 6, capital: 'no new capital' },
    ];
  }
  if (sector === 'Staking & Restaking') {
    return [
      { action: `Stake the chain's native asset through ${name} on ${chain} (approve plus stake).`, gas_actions: 2, minutes: 10, capital: '≈$100–$1,000 of the native asset' },
      { action: `Delegate or restake the receipt token if ${name} offers one, and keep both records.`, gas_actions: 1, minutes: 8, capital: 'no new capital' },
      { action: `Claim any staking reward ${name} reports after seven days.`, gas_actions: 1, minutes: 5, capital: 'no new capital' },
      { action: `Unstake a small share, then restake it to show a second staking action.`, gas_actions: 1, minutes: 12, capital: 'no new capital' },
      { action: `Restake the withdrawn share and leave the rest staked through the next snapshot.`, gas_actions: 2, minutes: 10, capital: 'no new capital' },
    ];
  }
  if (sector === 'Infra & Bridge') {
    const second = secondChain === null
      ? `Repeat the bridge round trip on the same ${chain} route once more.`
      : `Repeat the bridge round trip on ${secondChain}, a second chain ${name} lists.`;
    return [
      { action: `Bridge a small stablecoin amount into ${chain} through ${name} (approve plus bridge).`, gas_actions: 2, minutes: 10, capital: '≈$100–$1,000 of stablecoin' },
      { action: `Use the bridged funds once in an app on the destination side of ${name}.`, gas_actions: 1, minutes: 8, capital: 'no new capital' },
      { action: `Bridge a smaller amount back toward the origin on a second ${name} route.`, gas_actions: 2, minutes: 10, capital: 'no new capital' },
      { action: second, gas_actions: 2, minutes: 12, capital: 'no new capital' },
      { action: `Check ${name}'s own page for a claim or a fee, and claim only from a page it publishes.`, gas_actions: 0, minutes: 4, capital: 'no new capital' },
    ];
  }
  return [
    { action: `Open ${name} on ${chain} and connect a fresh wallet that holds only farming funds.`, gas_actions: 1, minutes: 6, capital: 'no capital yet' },
    { action: `Deposit a small stablecoin amount into ${name}'s main product (approve plus deposit).`, gas_actions: 2, minutes: 10, capital: CAPITAL },
    { action: `Hold the position for seven days so it is present in a second weekly snapshot.`, gas_actions: 0, minutes: 1, capital: 'the position stays at risk' },
    { action: `Make one more small action that ${name} reports, such as a second deposit or a vote.`, gas_actions: 2, minutes: 8, capital: 'no new capital' },
    { action: `Withdraw a share of the position and keep the rest open.`, gas_actions: 1, minutes: 6, capital: 'no new capital' },
  ];
}

/** One step as the single 20–600 character string board.json carries. */
function stepText(d: DraftStep, gas: number): FarmStep {
  const gasUsd = d.gas_actions * gas;
  const count = d.gas_actions === 1 ? '1 on-chain action' : `${d.gas_actions} on-chain actions`;
  const detail = d.gas_actions === 0 ? 'no on-chain action' : `${count} at $${gas.toFixed(2)} each`;
  let text = `${d.action} Est. gas $${gasUsd.toFixed(2)} (${detail}). Time: ${d.minutes} min. Capital: ${d.capital}.`;
  if (text.length > 600) text = `${text.slice(0, 596)}...`;
  if (text.length < 20) text = `${text} Hold the position and check the protocol's own page.`;
  return { text, gas_actions: d.gas_actions, gas_usd: gasUsd, minutes: d.minutes };
}

/** A protocol's plan on its routed chain: the sector's action sequence, that chain's tier and one explicit assumption step. */
export function planFor(name: string, chain: string, chains: string[], sector: Sector): FarmPlan {
  const tier = gasTierFor(chain);
  const second = chains.find((c) => c !== chain) ?? null;
  const drafts = draftsFor(sector, name, chain, second);
  const assumption: DraftStep = {
    action: `Assumption: this is a strategy template for the ${sector} sector on ${chain} (${tier.label}, $${tier.gas_usd.toFixed(2)}/action); the snapshot records no official campaign, quest or task for ${name}.`,
    gas_actions: 0,
    minutes: 1,
    capital: 'no capital',
  };
  const steps = [...drafts, assumption].map((d) => stepText(d, tier.gas_usd));
  const action_count = steps.reduce((n, s) => n + s.gas_actions, 0);
  return { sector, primary_chain: chain, gas_tier: tier, steps, action_count };
}

/** One capital tier of the EV matrix. */
export interface EvTier {
  capital_usd: number;
  tvl_share: number;
  expected_usd: number;
  gas_usd: number;
  gas_drag: number;
  net_usd: number;
  breakeven_fdv_usd: number;
}

/** The three-tier EV block: a 5% airdrop of implied FDV, pro-rata to the farmer's TVL share. */
export function evMatrix(plan: FarmPlan, tvl_usd: number, implied_p50: number): EvTier[] {
  const gas = plan.action_count * plan.gas_tier.gas_usd;
  return [100, 1000, 10000].map((capital) => {
    const share = capital / (tvl_usd + capital);
    const expected = 0.05 * implied_p50 * share;
    const gas_drag = gas / capital;
    return {
      capital_usd: capital,
      tvl_share: share,
      expected_usd: expected,
      gas_usd: gas,
      gas_drag,
      net_usd: expected - gas,
      breakeven_fdv_usd: (gas * (tvl_usd + capital)) / (0.05 * capital),
    };
  });
}

/** The $1,000-tier efficiency figure the board can sort on. */
export function farmEfficiency(plan: FarmPlan, tvl_usd: number, implied_p50: number): { net_usd: number; gas_drag: number; gas_usd: number; expected_usd: number } {
  const tier = evMatrix(plan, tvl_usd, implied_p50).find((t) => t.capital_usd === 1000)!;
  return { net_usd: tier.net_usd, gas_drag: tier.gas_drag, gas_usd: tier.gas_usd, expected_usd: tier.expected_usd };
}
