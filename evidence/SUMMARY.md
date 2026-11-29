# Local end-to-end run — evidence summary (2026-11-29)

Command: `npm run demo:local` (ganache chain 13337, 4 test wallets pre-funded)
Full transcript: local-demo-2026-11-29T14-58-14-088Z.log (an earlier run,
local-demo-2026-11-29T14-58-00-365Z.log, failed in the seller's signal
generator on a BigInt/hex type bug AFTER on-chain settlement had already
succeeded; fixed and re-run — kept for honesty.)

Key checkpoints from the successful run:
- Contracts deployed: TestUSD 0xdc413625f9bbf464b0fe729fb209893d6f0f5a00,
  TestHSK 0x440f6eb3734a6589daab2f5f90571824087c5694,
  ReceiptRegistry 0x9127b5aa49096f721098653d0d6cf025a8a79796,
  MiniAMM 0x87ce6928d9bfa7521bfe22ed943a5940b33d7192
- Liquidity seeded 1000 tHSK / 2000 tUSDC, spot = 2.000000 USDC/HSK
- Mandate registered: 0x821889c6a44b1a94bd1ed3e2dcd6efcbd0cdb19f2288abd3c5bf496d25793fa7
  (perTxCap 50000 = 0.05 tUSDC, totalCap 500000 = 0.5 tUSDC)
- GET /api/signal -> HTTP 402 with x402 accepts[] (scheme exact, network eip155:13337, amount 10000)
- Facilitator settled: settleTx 0xf1314393981599be1261a22d846046ec1e5b640b4fe81976f560b7ba087926d1,
  receiptTx 0x4a424f9ba63ccb8ad8eee9cbc9ff350a65a5d95de9d1e3392a098c43dfd7eee4, receipt index 0
- Signal delivered: LONG, drift +108 bps, confidence 91, refPrice 2.000000
- Trade executed under risk caps: 20 tUSDC -> 9.871580343970612988 tHSK,
  tx 0x8913ea5f6f0d3d673f8a725f3b48ce5cb07ca607269cd180bc3f9bb1977ca525
- Balance reconciliation: buyer 500 - 0.01 (signal) - 20 (trade) = 479.99 tUSDC;
  100 + 9.871580 = 109.871580 tHSK. Matches on-chain reads exactly.

Testnet status: DEPLOYED + full loop re-run on chain 133 (2026-11-29,
round 2) — see TESTNET.md in this folder for contract addresses, every
key transaction hash with explorer links, and the balance reconciliation.
Faucet actually dispenses 0.1 HSK/address/24h, which proved ample
(1 gwei gas price; total run cost ≈ 0.013 HSK across all wallets).
