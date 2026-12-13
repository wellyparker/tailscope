#!/usr/bin/env node
import { researchToken, briefMarkdown } from "./agent.mjs";

const mint = process.argv[2];
if (!mint) {
  console.error("Usage: node src/cli.mjs <solana-mint-address> [--json]");
  console.error("Example (USDC): node src/cli.mjs EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v");
  process.exit(1);
}
const report = await researchToken(mint);
console.log(process.argv.includes("--json") ? JSON.stringify(report, null, 2) : briefMarkdown(report));
