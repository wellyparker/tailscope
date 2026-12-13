# Superteam Earn submission draft — Long Tail, AI Agents track

**Project name:** TailScope

**One-line pitch:** Paste any Solana mint; an agent checks CoinGecko market data + on-chain facts and writes a due-diligence brief with an explained risk score and an explicit "could not verify" list.

**Track:** AI Agents

**Live app / demo:** (link video demo) · **GitHub:** https://github.com/wellyparker/tailscope (setelah push)

**Role of the CoinGecko API:** CoinGecko is the market core. For any mint the agent calls `/simple/token_price/solana` (price, market cap, 24h volume/change) and `/coins/solana/contract/{address}` (identity + listing status). "Not listed on CoinGecko" is itself a scored risk signal. Works on the public API; with `COINGECKO_API_KEY` set it uses the Pro/Analyst base URL. UI attributes "Data by CoinGecko API".

**How Solana is used:** Direct Solana JSON-RPC reads — `getTokenSupply`, `getTokenLargestAccounts` (holder concentration), `getParsedAccountInfo` (mint/freeze authorities) — combined with CoinGecko data into one brief. No wallet signing; read-only by design.

**What judges should try:** `npm start`, paste the USDC mint (lower risk) then any unlisted long-tail mint (high risk), compare the explained scores. Or CLI: `node src/cli.mjs <mint>`.

**Team X handles:** @bismuin (isi handle aktif bila ada pengganti)

**Built during hackathon:** Yes — new project built 13 Dec 2026 in the 1–15 Dec window.
