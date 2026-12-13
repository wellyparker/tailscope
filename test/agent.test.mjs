import { test } from "node:test";
import assert from "node:assert/strict";
import { riskScore, briefMarkdown } from "../src/agent.mjs";

test("unlisted concentrated token scores high", () => {
  const r = riskScore(
    { listed: false, marketCapUsd: null, volume24hUsd: null },
    { top10SharePct: 95, mintAuthority: "abc", freezeAuthority: "def" }
  );
  assert.equal(r.score, 75);
  assert.ok(r.reasons.length >= 4);
});

test("listed liquid dispersed token scores low", () => {
  const r = riskScore(
    { listed: true, marketCapUsd: 5e9, volume24hUsd: 2e8 },
    { top10SharePct: 20, mintAuthority: null, freezeAuthority: null }
  );
  assert.equal(r.score, 0);
});

test("brief contains verdict, sources and unverified section", () => {
  const md = briefMarkdown({
    mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
    market: { symbol: "USDC", listed: true, priceUsd: 1, marketCapUsd: 1e10, volume24hUsd: 1e9 },
    chain: { supply: 1e10, decimals: 6, mintAuthority: null, freezeAuthority: null, top10SharePct: 40 },
    risk: { score: 5, reasons: ["+5 example"] },
    verdict: "LOWER RISK",
    unverified: ["Team identity not checked."],
  });
  assert.match(md, /LOWER RISK/);
  assert.match(md, /Data by CoinGecko API/);
  assert.match(md, /Could not verify/);
});

test("unverified holder concentration is null, not 0%, and adds no points", () => {
  const r = riskScore(
    { listed: true, marketCapUsd: 5e9, volume24hUsd: 2e8 },
    { top10SharePct: null, mintAuthority: null, freezeAuthority: null }
  );
  assert.equal(r.score, 0);
  const md = briefMarkdown({
    mint: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
    market: { symbol: "BONK", listed: true, priceUsd: 0.00000189, marketCapUsd: 1.66e8, volume24hUsd: 1e7 },
    chain: { supply: 8.8e13, decimals: 5, mintAuthority: null, freezeAuthority: null, top10SharePct: null },
    risk: { score: 0, reasons: [] },
    verdict: "LOWER RISK",
    unverified: ["Largest-accounts lookup returned nothing — holder concentration unverified."],
  });
  assert.match(md, /Top 10 holders: unverified/);
  assert.match(md, /Price: \$0\.00000189/);
  assert.doesNotMatch(md, /Price: \$0\s/);
});
