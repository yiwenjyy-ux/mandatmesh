# HashKey Chain testnet run — evidence (2026-11-29, round 2)

Network: HashKey Chain testnet, chain ID **133**, RPC https://testnet.hsk.xyz,
explorer https://testnet-explorer.hskchain.net

Commands: `npm run compile` → `npm run deploy` → seller server (bg) →
`node agents/buyer/agent.js`. Full transcript: `testnet-demo-2026-11-29.log`.

## Funding (faucet, https://faucet.hsk.xyz)

The faucet actually dispenses **0.1 HSK** per address per 24h (not 1 HSK).
Verified via `eth_getBalance` before deploying:

- deployer 0x9C9d2801F25fD61a77FB2d6afB243Ef05963D351 — 0.1 HSK
- facilitator 0x346C4825cF86A277916e99bc328D4BB86C1dBc9A — 0.1 HSK

Gas price on chain 133 was 1 gwei at run time, so 0.1 HSK was ample:
the whole deploy + loop cost ≈ 0.013 HSK across all wallets.
The buyer agent also needs native HSK for its AMM swap (approve + swap),
so the deployer transferred **0.01 HSK** to the buyer (testnet-internal
transfer): tx
[0x7608d9c523473fe2f4b889bbb8030e718b14e5c7308b0f8530ddd0f37a01f4a7](https://testnet-explorer.hskchain.net/tx/0x7608d9c523473fe2f4b889bbb8030e718b14e5c7308b0f8530ddd0f37a01f4a7)

## Deployment (deployments/133.json)

| Contract | Address | Deploy tx |
|---|---|---|
| TestUSD | 0xdc413625f9bbf464b0fe729fb209893d6f0f5a00 | [0x53cfff35…904f](https://testnet-explorer.hskchain.net/tx/0x53cfff35d844d65ea051f1bbf120bcb22f936602c3322b209715650cfbea904f) |
| TestHSK | 0x440f6eb3734a6589daab2f5f90571824087c5694 | [0x9a327dec…029f](https://testnet-explorer.hskchain.net/tx/0x9a327dec2e67095117ba43e87c8b4c8eca5177f00b64552ef214c451559d029f) |
| ReceiptRegistry | 0x9127b5aa49096f721098653d0d6cf025a8a79796 | [0x510c241d…a319](https://testnet-explorer.hskchain.net/tx/0x510c241d4577e6ad42acbb91d022f14d995b69dfe5cf59b83105fbf9cfe9a319) |
| MiniAMM | 0x87ce6928d9bfa7521bfe22ed943a5940b33d7192 | [0xb0c7be88…3dd2](https://testnet-explorer.hskchain.net/tx/0xb0c7be885d70854dcaab72c700616dde7bc8cd5abf3af9dc12c100bd92253dd2) |

Liquidity seeded by deploy script: 1000 tHSK / 2000 tUSDC, spot = 2.000000
USDC/HSK. Buyer funded with 500 tUSDC + 100 tHSK, seller with 10 tUSDC.

## Full loop, re-run on testnet

- Mandate registered (seller verified the EIP-712 signature):
  `0x5ac0b86a376bb81dcf719aa04648ff512cc9c8c52a30d5c8bc0cdeeddf710c16`
  (perTxCap 0.05 tUSDC, totalCap 0.5 tUSDC, scope `signal-purchase`)
- `GET /api/signal` → **HTTP 402**, x402 requirements: scheme `exact`,
  network `eip155:133`, amount 10000 (0.01 tUSDC), payTo = seller agent
- Facilitator settled the EIP-3009 authorization on-chain:
  settle tx
  [0x45e1040b329c5b249119bf0f57e28a5db5020a4f3e3ec58218cb8a1b98abebfb](https://testnet-explorer.hskchain.net/tx/0x45e1040b329c5b249119bf0f57e28a5db5020a4f3e3ec58218cb8a1b98abebfb)
- Receipt written to ReceiptRegistry (index **0**, block 36389821):
  receipt tx
  [0x84bdc5ee3867347eb661a18c3e885f2a0d9380fbe6b449f5b2d8b76e52391583](https://testnet-explorer.hskchain.net/tx/0x84bdc5ee3867347eb661a18c3e885f2a0d9380fbe6b449f5b2d8b76e52391583)
  — post-run `eth_call receiptCount()` on the registry returns **1**
- Signal delivered: **LONG**, drift +48 bps, confidence 71, refPrice 2.000000
- Risk-capped trade executed by buyer: 20 tUSDC → 9.871580343970612988 tHSK,
  swap tx
  [0xaa5b454d0d594ed3abb26df66cf78ab7f49b1bf2a11a34413823f79c5cd828b3](https://testnet-explorer.hskchain.net/tx/0xaa5b454d0d594ed3abb26df66cf78ab7f49b1bf2a11a34413823f79c5cd828b3)
- Balance reconciliation (on-chain reads): buyer 500 − 0.01 (signal) − 20
  (trade) = **479.99 tUSDC**; 100 + 9.871580 = **109.871580 tHSK**; seller
  10 + 0.01 = **10.01 tUSDC**. Exact match.

## Round 3 (2026-11-29) — fresh loop recorded for the demo video

A second full loop was run live on testnet for the video, this time taking the
SHORT branch: mandate `0x56534744…6e43` → 402 → settlement
[0xa5880374…d43d8f](https://testnet-explorer.hskchain.net/tx/0xa5880374656f3fc597ba03dcd9d44c54dcc907a6c0e6ff90b3cfb029dbd43d8f)
(block 36389928, status OK) → receipt **#1**
([0x34f0ecf6…6397](https://testnet-explorer.hskchain.net/tx/0x34f0ecf6375750b56ba6a61aa47c88375250d85e92ca9ad81f96608b0b386397))
→ SHORT signal (drift −56 bps, confidence 73) → risk-capped sell
9.803252 tHSK → 19.74509 tUSDC
([0xa74fb4d2…abe2](https://testnet-explorer.hskchain.net/tx/0xa74fb4d29bbf99cba475a0cdf038da118622fd8a54c0c63f578694ae2a46abe2)).
Reconciliation: buyer 479.99 − 0.01 + 19.74509 = **499.72509 tUSDC**,
109.871580 − 9.803252 = **100.068329 tHSK** — exact. `receiptCount()` now
returns **2**. Transcript: `evidence/testnet-demo-round3.log`.

## Remaining native balances after round 2

- deployer 0.08737 HSK · facilitator 0.09971 HSK · buyer 0.00989 HSK —
  enough headroom for many more demo runs; each faucet address can claim
  another 0.1 HSK after 24h if ever needed.

## Dashboard

`npm run dashboard` works against testnet unchanged (defaults to the
testnet RPC + deployments/133.json). Smoke-tested 2026-11-29: `/api/state`
returned chainId 133 with live balances (buyer 479.99 / 109.8716, seller
10.01) and AMM reserves. For the video, run seller + dashboard side by side
so settlements stream into the event feed live.
