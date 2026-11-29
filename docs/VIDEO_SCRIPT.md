# 演示视频脚本大纲（目标 ~2 分钟，中英字幕可选）

1. **0:00–0:15 问题** — Agent 经济缺一层「可审计的授权支付」：让 Agent 自由花钱危险，
   每笔都人工批又不可扩展。MandateMesh：先签有界授权（Mandate），再按 x402 逐笔结算，
   每笔留链上回执。
2. **0:15–0:35 看板开场** — 展示 Dashboard：两个 Agent、AMM 池、空回执表。
   买方 Agent 启动，签发 Payment Mandate（特写字段：单笔上限 0.05、总额 0.5、有效期 1h、范围 signal-purchase），
   卖方核验签名并注册（events 流实时滚动）。
3. **0:35–1:05 支付闭环** — 买方请求信号 → HTTP **402** 与 payment requirements 特写 →
   买方签 EIP-3009 授权（免 gas）→ Facilitator 双重核验（Mandate 签名 + 限额 + nonce 未用）→
   链上结算 tx + ReceiptRegistry 回执 #0 出现（切测试网浏览器验证同一笔）。
4. **1:05–1:35 交易闭环（Track 1）** — 信号交付（LONG, confidence 91）→ 风控模块逐项打勾
   （单笔 ≤20 USDC、滑点 ≤1%、信号非 FLAT）→ AMM 成交 tx → 余额前后对比。
5. **1:35–2:00 落点** — 三个可验证链接（结算 tx / 回执 / 成交 tx）同屏；
   一句话 roadmap：facilitator 适配官方 HSP MCP Gateway（app_key 后即插即换）、
   TestUSD 切官方测试网 USDC（域已对齐）、AMM 适配 HSKSwap SwapRouter02。
