# TailScope 🔭

**A due-diligence agent for long-tail Solana tokens.** Paste any mint address; TailScope pulls live market data from the CoinGecko API and on-chain facts from Solana RPC, then writes a brief with a transparent, explained risk score — including an explicit list of what it could **not** verify.

Built for the **Long Tail Hackathon** (CoinGecko API × Superteam), **AI Agents** track, during the 1–15 Dec 2026 build window.

## Why

Long-tail tokens are where retail gets hurt: thin liquidity, concentrated holders, live mint/freeze authorities, and no verified market data. Checking all of that by hand takes 20 minutes across five tabs. TailScope does it in one paste and shows its work — every risk point is explained, and unknowns are labeled instead of hidden.

## Run it

Requires Node.js 20+. No dependencies, nothing to install.

```bash
# Web UI
npm start            # http://localhost:8787

# CLI
node src/cli.mjs EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v          # USDC brief
node src/cli.mjs DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263 --json # BONK, JSON

# Tests
npm test
```

## How CoinGecko API is used

CoinGecko data is the market core of every brief:

- `GET /simple/token_price/solana` — price, market cap, 24h volume and change by mint address.
- `GET /coins/solana/contract/{address}` — coin identity (name/symbol) and market data fallback; a 404 here is itself a signal ("not listed") that feeds the risk score.

Without a key it uses CoinGecko's public API (rate-limited, with retry/backoff). Set `COINGECKO_API_KEY` in `.env` (see `env.example`) and it switches to the Pro/Analyst base URL with the `x-cg-pro-api-key` header. Market data shown in the UI is attributed: **Data by CoinGecko API**.

## How Solana is used

Solana on-chain data is read directly via JSON-RPC (mainnet-beta, with public fallback lanes and rate-limit-aware sequential calls):

- `getTokenSupply` — supply and decimals.
- `getTokenLargestAccounts` — holder concentration (top-10 share of supply).
- `getParsedAccountInfo` — mint and freeze authority status.

## The risk score

0–100, higher = riskier. TailScope's own computation, **not** a CoinGecko field. Points for: not listed on CoinGecko (+30), market cap under $1M (+15), volume/market-cap extremes (+10–15), top-10 holder concentration (+5–25), live mint authority (+10), live freeze authority (+10). Every point appears in the brief with its reason.

## Screenshots

![TailScope home](docs/screenshots/01-home.png)

![USDC brief — LOWER RISK 0/100](docs/screenshots/02-usdc-brief.png)

![BONK brief](docs/screenshots/03-bonk-brief.png)

![Risk score close-up](docs/screenshots/04-risk-score.png)

## Honest limits

- Public CoinGecko/RPC lanes rate-limit; the agent retries and labels missing data as unverified rather than guessing.
- It does not check team identity, audits, socials, or LP lock status.
- Not financial advice.
