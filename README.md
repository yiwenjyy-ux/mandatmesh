# MandateMesh

**Bounded, auditable agent-to-agent payments on HashKey Chain.**
Built for the HSK Chain Horizon Hackathon (Seoul) — Track 2 *Agent Payments &
A2A Settlement (HSP)*, also entered in Track 1 *AI Agent Trading*.

## The idea

AI agents can't be given a blank cheque, and they can't ask a human to approve
every micropayment either. MandateMesh implements the HSP pattern end-to-end:

1. **Mandate** — the buyer agent issues an EIP-712-signed *Payment Mandate*:
   who may be paid, a per-transaction cap, a total cap, an expiry and a task
   scope. A standing, bounded authorization — not a blank cheque.
2. **x402 payment** — the seller's API answers `402 Payment Required` with
   x402 payment requirements. The buyer pays with a gasless EIP-3009
   `TransferWithAuthorization` (the x402 `exact` scheme).
3. **Settlement + receipt** — a facilitator (the HSP Gateway role) verifies
   *both* signatures and the mandate caps, settles on-chain, and writes a
   verifiable receipt to `ReceiptRegistry` — one auditable record per paid task.
4. **Trade** — the buyer is a trading agent: it spends the signal it just
   bought, executing a swap on an AMM under hard-coded risk guardrails
   (per-trade cap, slippage limit, no trade on a FLAT signal).

A live dashboard renders mandates, settlements, receipts, pool state and
balances as they happen.

## Architecture

| Path | Role |
|---|---|
| `contracts/TestUSD.sol` | ERC-20 with EIP-3009; EIP-712 domain aligned with HashKey testnet USDC (`USD Coin` / `2`) |
| `contracts/TestHSK.sol` | 18-decimal test token for the demo pair |
| `contracts/ReceiptRegistry.sol` | One verifiable on-chain receipt per paid task |
| `contracts/MiniAMM.sol` | Constant-product AMM demo venue (HSKSwap is a Uniswap V3 fork whose testnet addresses are unpublished; the venue is behind an adapter) |
| `agents/seller/server.js` | Service agent: `POST /api/mandates`, `GET /api/signal` (x402-gated) |
| `agents/buyer/agent.js` | Trading agent: mandate → pay → signal → risk-checked swap |
| `facilitator/facilitator.js` | Gateway role: dual-signature + cap verification, settlement, receipts |
| `dashboard/` | Live dashboard (chain state + event feed) |
| `scripts/` | `compile.js` (solc), `deploy.js`, `demo-local.js` (one-command full loop) |

The production facilitator is designed to be swapped for the official
**HSP Agentic Payment MCP server** (`https://mcp-qa.hashkeymerchant.com/` —
`create_order → prepare_payment → sign → finalize/submit → query_payment`)
once team `app_key`/`app_secret` credentials are issued; the mandate and
verification contract stays identical.

## Run it

```bash
npm install

# 1) One-command local end-to-end demo (in-process chain, test wallets)
npm run demo:local

# 2) HashKey Chain testnet (chain 133, https://testnet.hsk.xyz)
#    - generate test-only wallets OUTSIDE the repo (see below)
#    - fund the deployer + facilitator from https://faucet.hsk.xyz
npm run compile
npm run deploy          # writes deployments/133.json
npm run seller          # http://127.0.0.1:4021
npm run buyer           # one full buy-signal-and-trade run
npm run dashboard       # http://127.0.0.1:4030
```

### Wallets & safety

- All wallets are **testnet-only**, generated for this project, and stored
  **outside the repository** at `~/workspace/hsk-hackathon-private/wallets.json`
  (mode 600). No private key is ever committed.
- Everything runs on test tokens with no monetary value. Nothing in this
  repository touches mainnet funds.

## Verified on HashKey Chain testnet (2026-11-29)

Same full loop, live on chain 133: contracts deployed (TestUSD
0xdc4136…5a00, TestHSK 0x440f6e…5694, ReceiptRegistry 0x9127b5…9796,
MiniAMM 0x87ce69…7192), pool seeded at 2.00 USDC/HSK, mandate registered,
`402 → EIP-3009 settlement (receipt #0) → LONG signal → risk-capped swap
20 tUSDC → 9.8716 tHSK`, balances reconcile exactly. Transaction links and
details: `evidence/TESTNET.md`; deployment record: `deployments/133.json`.

## Verified locally (2026-11-29)

Full loop on a local chain: 4 contracts deployed, pool seeded at 2.00
USDC/HSK, mandate registered, `402 → EIP-3009 → on-chain settlement
(receipt #0) → LONG signal (confidence 91) → risk-capped swap
20 tUSDC → 9.8716 tHSK`, balances reconcile to the cent. Transcript in
`evidence/`.

## Network facts

- HashKey Chain testnet: RPC `https://testnet.hsk.xyz`, chain ID **133**,
  explorer `https://testnet-explorer.hskchain.net`, faucet `https://faucet.hsk.xyz`
- Mainnet: chain ID **177** (prize claim requires a mainnet deployment —
  see hackathon rules)

Plan and judging mapping: `docs/PLAN.md` · Demo video outline: `docs/VIDEO_SCRIPT.md`
· Submission copy (final, EN + ZH): `docs/SUBMISSION.md` · Demo video (1:55,
1080p, burned-in EN subtitles): `out/mandatemesh-demo.mp4`
