# HSK Chain Horizon Hackathon — 作战方案（一页纸）

**赛事**：HSK Chain Horizon Hackathon · Seoul（DoraHacks `hskchainseoul`）
**截止**：2026-12-03 12:00（北京时间）｜奖池 12,000 USDT（每赛道 6,000 = 3000/2000/1000）
**提交物**：Git 仓库 + 演示视频 + 基本项目信息（报名由主线另行处理，本仓不做站内提交）

## 项目：MandateMesh

> 一个让 AI Agent 之间「先授权、后付款、全程可审计」的支付轨道：
> 交易 Agent 向信号 Agent 购买交易信号，全程只花 3 步链上动作完成
> **Mandate 签发 → x402 支付 → 链上结算 + 可验证回执**，再凭信号在 AMM 上
> 完成一笔带硬风控的交易。看板实时呈现每一笔授权、结算与回执。

### 为什么这样打（赛道策略）

- **主攻 Track 2（Agent Payments & A2A）**：赛道指定用 HSP，而 HSP 的本质就是
  「收款方条款 → Payment Mandate → 钱包签名 → Gateway 核验结算」。
  MandateMesh 把这条链路做成可运行的最小闭环：EIP-712 签名的 Mandate
  （单笔上限/总额上限/有效期/任务范围）+ x402 `exact`（EIP-3009 免 gas 授权）
  + Facilitator（HSP Gateway 的等价实现）+ ReceiptRegistry 链上回执。
  评委四维（完整性/逻辑/技术/可落地）全部有实物对应。
- **兼报 Track 1（AI Agent Trading）**：同一个买方 Agent 就是交易 Agent——
  它付费买信号、按信号在 AMM 上交易，风控是代码级硬约束（单笔上限、
  滑点保护、FLAT 不交易、Mandate 总额上限）。赛道明说不看盈利、只看功能，
  正合此设计。两赛道共用一个仓库、一套部署，边际成本只多一段交易逻辑。
- **宁可小而全**：信号源是确定性规则引擎（无外部 API 依赖、演示必成功）；
  支付币种用自部署 TestUSD（EIP-712 域与测试网真 USDC 完全一致：
  `USD Coin`/`2`），拿到官方测试网 USDC 后改一个地址即可切真币。

## 技术事实清单（2026-11-29 实测/核实）

| 项 | 值 | 来源 |
|---|---|---|
| 测试网 RPC / Chain ID | `https://testnet.hsk.xyz` / **133** | 官方 docs + 本机 curl 实测 `eth_chainId=0x85`、区块高度 0x22b3f42 |
| 测试网浏览器 | `https://testnet-explorer.hskchain.net`（viem 口径作 `.hsk.xyz`） | 官方 Developer QuickStart |
| 主网 RPC / Chain ID | `https://mainnet.hsk.xyz` / **177** | 官方 docs + curl 实测 `0xb1` |
| 原生代币 | HSK（18 位） | 官方 docs |
| 水龙头 | `https://faucet.hsk.xyz`：连钱包→填地址→可能有验证步骤；数量/冷却官方未公布（第三方旁证 0.01–0.1 HSK）；**无 API** | 官方 Faucets 文档 |
| 废弃旧测试网 | Chain ID 230315 / tHSK — 勿用 | thirdweb/coinfactory 标注 discard |
| HSP 官方集成 | 托管 **MCP Server** `https://mcp-qa.hashkeymerchant.com/`，工具 `get_chain_config/create_order/prepare_payment/finalize_payment/submit_payment/query_payment`；Mandate 用 x402 v2 `method_data` 的 Cart Mandate 模式 | 参赛项目实证记录 + 赛事页原文 |
| HSP 凭证 | Merchant Gateway 的 `app_key/app_secret` 需邮件 `hsp_hackathon@hashkey.com` 申请（往届参赛项目实证）；官方无 npm/pip SDK、无官方示例仓 | SplitSettl 项目页 |
| x402 第三方 SDK | `uvd-x402-sdk`（pip），facilitator `https://facilitator.ultravioletadao.xyz`；HashKey 测试网 USDC 域 = `USD Coin`/`2`、6 位小数；USDT 无 EIP-3009 不可用 | PyPI |
| 测试网 USDC 地址 | **未查到**官方出处 → 本项目自部署 TestUSD 替代（域对齐） | — |
| HSKSwap | Uniswap V3 fork；主网 SwapRouter02 `0x2c16f…D8F3`、Factory `0x972c…c742`（第三方拆包，写死前需 Blockscout 复核）；**测试网地址未公布**，测试网 subgraph 存在 | 第三方研究笔记 |
| 赛事 Guide 子页 | `…/hskchainseoul/agentic-payment-guide`（同构 slug 推测，未验证）；DoraHacks 挡文本抓取，需真浏览器抄录 | competehub 镜像（印度版） |
| ⚠️ 领奖条件 | 赛事页原文：**获奖团队须把项目部署到 HSK Chain 主网才能领奖**；入选 Demo 的团队亦须主网部署合约 | 赛事 detail 页 |

## 架构

```
agents/buyer   交易/买方 Agent：签发 Mandate → 402 → EIP-3009 付款 → 收信号 → 风控交易
agents/seller  服务/卖方 Agent：x402 网关 API（/api/mandates, /api/signal）
facilitator/   结算层（HSP Gateway 等价物）：双签名+限额核验 → 链上结算 → 写回执
contracts/     TestUSD(EIP-3009) · TestHSK · ReceiptRegistry · MiniAMM(V3 未公布测试网地址前的等价池)
dashboard/     看板：授权/结算/回执/池子/余额实时渲染（读链 + events.jsonl）
scripts/       compile / deploy / demo-local（一键本地全闭环）
```

## 当前状态（2026-11-29）

- ✅ 本地全闭环已跑通（ganache 链 13337）：部署 4 合约 → 注流动性 →
  Mandate 注册 → 402 → 结算上链（回执 #0）→ 信号交付（LONG, conf 91）→
  风控交易 20 tUSDC → 9.8716 tHSK，余额对账一致。证据见 `evidence/`。
- ⛔ 测试网部署卡在水龙头：4 个测试钱包余额均为 0，faucet 需真浏览器
  连钱包领取（文本抓取拿不到领取面板）。钱包地址见进度汇报。
- ⏭ 下一步：领水 → `npm run deploy`（默认即测试网）→ 测试网跑同一闭环 →
  录演示视频 → （可选）邮件申请 HSP app_key/app_secret 后把 facilitator
  适配到官方 MCP QA 端点。

## 演示视频脚本大纲（约 2 分钟）

见 `docs/VIDEO_SCRIPT.md`。
