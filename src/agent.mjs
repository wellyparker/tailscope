// TailScope — long-tail Solana token due-diligence agent.
// Data by CoinGecko API (market data) + Solana JSON-RPC (on-chain facts).
// No dependencies. Node 20+ (global fetch).

const CG_PUBLIC = "https://api.coingecko.com/api/v3";
const CG_PRO = "https://pro-api.coingecko.com/api/v3";
const SOLANA_RPCS = process.env.SOLANA_RPC_URL
  ? [process.env.SOLANA_RPC_URL]
  : ["https://api.mainnet-beta.solana.com", "https://solana-rpc.publicnode.com", "https://rpc.ankr.com/solana"];

function cgBase() {
  return process.env.COINGECKO_API_KEY ? CG_PRO : CG_PUBLIC;
}

async function cg(path) {
  const headers = { accept: "application/json" };
  if (process.env.COINGECKO_API_KEY) headers["x-cg-pro-api-key"] = process.env.COINGECKO_API_KEY;
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt) await new Promise((r) => setTimeout(r, 2000 * attempt));
    const res = await fetch(cgBase() + path, { headers });
    if (res.ok) return res.json();
    if (res.status !== 429) throw new Error(`CoinGecko ${res.status} on ${path}`);
  }
  throw new Error(`CoinGecko 429 (rate limited) on ${path}`);
}

async function rpc(method, params) {
  let lastErr;
  for (let round = 0; round < 3; round++) {
   if (round) await new Promise((r) => setTimeout(r, 1500 * round));
   for (const endpoint of SOLANA_RPCS) {
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      });
      const body = await res.json();
      if (body.error) throw new Error(body.error.message);
      return body.result;
    } catch (e) { lastErr = e; /* rate-limited lane: try next RPC */ }
   }
  }
  throw new Error(`Solana RPC ${method} failed on all endpoints: ${lastErr?.message}`);
}

const isMint = (s) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s || "");

/** Market snapshot from CoinGecko for one Solana mint. Returns null fields when unlisted. */
export async function marketSnapshot(mint) {
  const out = { listed: false, priceUsd: null, marketCapUsd: null, volume24hUsd: null, change24hPct: null, name: null, symbol: null };
  try {
    const data = await cg(
      `/simple/token_price/solana?contract_addresses=${mint}&vs_currencies=usd&include_market_cap=true&include_24hr_vol=true&include_24hr_change=true`
    );
    const row = data[mint.toLowerCase()] || data[mint];
    if (row && typeof row.usd === "number") {
      out.listed = true;
      out.priceUsd = row.usd;
      out.marketCapUsd = row.usd_market_cap ?? null;
      out.volume24hUsd = row.usd_24h_vol ?? null;
      out.change24hPct = row.usd_24h_change ?? null;
    }
  } catch { /* unlisted or rate-limited: keep nulls, agent reports it as unverified */ }
  try {
    const coin = await cg(`/coins/solana/contract/${mint}`);
    out.name = coin.name ?? null;
    out.symbol = (coin.symbol ?? "").toUpperCase() || null;
    if (coin.market_data) {
      out.listed = true;
      out.priceUsd ??= coin.market_data.current_price?.usd ?? null;
      out.marketCapUsd ??= coin.market_data.market_cap?.usd ?? null;
      out.volume24hUsd ??= coin.market_data.total_volume?.usd ?? null;
    }
  } catch { /* not a CoinGecko-listed coin */ }
  return out;
}

/** On-chain facts from Solana RPC: supply, decimals, authorities, holder concentration. */
export async function onchainFacts(mint) {
  // Sequential on purpose: public RPC lanes rate-limit parallel bursts.
  const supply = await rpc("getTokenSupply", [mint]);
  const largest = await rpc("getTokenLargestAccounts", [mint]).catch(() => null);
  const parsed = await rpc("getParsedAccountInfo", [mint, { encoding: "jsonParsed" }]).catch(() => null);
  const info = parsed?.value?.data?.parsed?.info ?? {};
  const total = Number(supply.value.uiAmountString ?? supply.value.uiAmount ?? 0);
  const holders = (largest?.value ?? []).map((h) => ({
    address: h.address,
    uiAmount: Number(h.uiAmountString ?? h.uiAmount ?? 0),
    sharePct: total > 0 ? (Number(h.uiAmountString ?? h.uiAmount ?? 0) / total) * 100 : null,
  }));
  return {
    supply: total,
    decimals: supply.value.decimals,
    mintAuthority: info.mintAuthority ?? null,
    freezeAuthority: info.freezeAuthority ?? null,
    topHolders: holders,
    // null (not 0) when the lookup returned nothing: 0% would falsely claim dispersion.
    top10SharePct: holders.length ? holders.slice(0, 10).reduce((a, h) => a + (h.sharePct ?? 0), 0) : null,
  };
}

/**
 * Transparent risk score 0-100 (higher = riskier). Every point is explained.
 * This score is TailScope's own computation, not a CoinGecko field.
 */
export function riskScore(market, chain) {
  const reasons = [];
  let score = 0;
  if (!market.listed) { score += 30; reasons.push("+30 not listed on CoinGecko (no verified market data)"); }
  if (market.marketCapUsd != null && market.marketCapUsd < 1_000_000) { score += 15; reasons.push("+15 market cap under $1M (thin long tail)"); }
  if (market.volume24hUsd != null && market.marketCapUsd) {
    const ratio = market.volume24hUsd / market.marketCapUsd;
    if (ratio < 0.01) { score += 15; reasons.push("+15 24h volume under 1% of market cap (exit liquidity risk)"); }
    else if (ratio > 1) { score += 10; reasons.push("+10 24h volume exceeds market cap (wash-trading / churn risk)"); }
  }
  if (chain.top10SharePct != null && chain.top10SharePct > 80) { score += 25; reasons.push(`+25 top 10 holders control ${chain.top10SharePct.toFixed(1)}% of supply`); }
  else if (chain.top10SharePct != null && chain.top10SharePct > 50) { score += 15; reasons.push(`+15 top 10 holders control ${chain.top10SharePct.toFixed(1)}% of supply`); }
  else if (chain.top10SharePct != null && chain.top10SharePct > 30) { score += 5; reasons.push(`+5 top 10 holders control ${chain.top10SharePct.toFixed(1)}% of supply`); }
  if (chain.mintAuthority) { score += 10; reasons.push("+10 mint authority still active (supply can inflate)"); }
  if (chain.freezeAuthority) { score += 10; reasons.push("+10 freeze authority still active (accounts can be frozen)"); }
  return { score: Math.min(100, score), reasons };
}

export async function researchToken(mint) {
  if (!isMint(mint)) throw new Error("Not a valid Solana mint address (base58, 32-44 chars).");
  const [market, chain] = await Promise.all([marketSnapshot(mint), onchainFacts(mint)]);
  const risk = riskScore(market, chain);
  const unverified = [];
  if (!market.listed) unverified.push("CoinGecko has no market listing for this mint — price/liquidity unverified.");
  if (market.volume24hUsd == null) unverified.push("24h volume unavailable from CoinGecko.");
  if (!chain.topHolders.length) unverified.push("Largest-accounts lookup returned nothing — holder concentration unverified.");
  unverified.push("Team identity, audits and off-chain claims are not checked by this agent.");
  return {
    mint,
    generatedAt: new Date().toISOString(),
    market,
    chain,
    risk,
    verdict: risk.score >= 60 ? "HIGH RISK" : risk.score >= 35 ? "MEDIUM RISK" : "LOWER RISK",
    unverified,
    sources: ["CoinGecko API (market data)", "Solana JSON-RPC (supply, authorities, largest accounts)"],
  };
}

export function briefMarkdown(r) {
  const usd = (n) => {
    if (n == null) return "n/a";
    if (n !== 0 && Math.abs(n) < 0.01) return "$" + n.toPrecision(3);
    return "$" + n.toLocaleString("en-US", { maximumFractionDigits: 2 });
  };
  const lines = [
    `# TailScope brief — ${r.market.symbol ?? "unknown token"} (${r.mint})`,
    ``,
    `**Verdict: ${r.verdict}** (risk score ${r.risk.score}/100, TailScope's own computation)`,
    ``,
    `## Market (Data by CoinGecko API)`,
    `- Listed on CoinGecko: ${r.market.listed ? "yes" : "no"}`,
    `- Price: ${usd(r.market.priceUsd)}  Market cap: ${usd(r.market.marketCapUsd)}  24h volume: ${usd(r.market.volume24hUsd)}`,
    ``,
    `## On-chain (Solana RPC)`,
    `- Supply: ${r.chain.supply.toLocaleString("en-US")}  Decimals: ${r.chain.decimals}`,
    `- Mint authority: ${r.chain.mintAuthority ?? "revoked/none"}  Freeze authority: ${r.chain.freezeAuthority ?? "revoked/none"}`,
    `- Top 10 holders: ${r.chain.top10SharePct == null ? "unverified" : r.chain.top10SharePct.toFixed(1) + "% of supply"}`,
    ``,
    `## Why this score`,
    ...r.risk.reasons.map((x) => `- ${x}`),
    ``,
    `## Could not verify`,
    ...r.unverified.map((x) => `- ${x}`),
  ];
  return lines.join("\n");
}
