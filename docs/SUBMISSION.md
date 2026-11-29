# MandateMesh — DoraHacks 提交文案（定稿）

> 用途：HSK Chain Horizon Hackathon · Seoul，Submit Build → Create new Build 表单逐项照抄。
> 主报赛道：**Track 2 — Agent Payments & A2A Settlement**；同一 Build 另行再提交一次到
> **Track 1 — AI Agent Trading**（表单 Track 字段单选，故提交两次，内容相同）。
> 文案口径：与仓库实际实现严格一致，不夸大；等价实现/替代组件均如实标注（见 About 中
> "What is a stand-in, honestly" 一节）。视频链接与联系方式待 Yi 本人补（见文末清单）。

---

## Title *（项目名）

```text
MandateMesh
```

## Tagline *（一句话简介）

EN（提交用，表单语言为英文）：

```text
Bounded, auditable agent-to-agent payments on HashKey Chain: sign one mandate, settle every micropayment on-chain with a verifiable receipt.
```

中文版（备用/对照）：

```text
给 AI Agent 的钱装上缰绳：签一次有界授权，每笔微支付都走 x402 链上结算，并留下一张可验证的链上回执。
```

## Links

- **GitHub Repo** *：填本项目 GitHub 仓库地址（Yi 推送后补链接；仓库内容即本目录）。
- **Project Website**：建议留空，或填 GitHub 仓库地址（本项目无独立站点；看板为本地运行
  `npm run dashboard`，README 有运行方式）。
- **Video** *：YouTube 链接 — ⏳ 待 Yi 上传演示视频后补（视频文件 `out/mandatemesh-demo.mp4`）。
- **Project Logo**：可选，未准备则跳过（不影响提交）。

## Tags

勾选：**Crypto/Web3**、**AI**（表单可选集：Crypto/Web3、Quantum Computing、Space、AI、
Robotics、Biotechnology、Other — 本项目只勾前两项）。

## Track *

- 主提交：`Agent Payments & A2A Settlement`
- 第二次提交（同一 Build）：`AI Agent Trading`

## Looking for teammates

`No`（一人团队）。

## Team Info

Introduce your team（英文，提交用）：

```text
Solo builder. I design and ship full-stack Web3/AI agent prototypes end-to-end —
smart contracts, agent services, settlement infrastructure and live dashboards —
with every claim in this submission backed by a transaction on the public testnet
explorer.
```

中文版（对照）：

```text
一人团队。独立完成从智能合约、Agent 服务、结算层到实时看板的端到端开发；
本提交中的每一项功能陈述，都能在公开测试网浏览器上找到对应交易验证。
```

Invite members：无（单人）。

## Contact Info *（仅主办方可见，⏳ 待 Yi 本人填）

- Telegram（主联系，必填）：`@________`（Yi 的 Telegram 用户名）
- Backup contact（三选一）：Discord 用户名 / WhatsApp / 微信 ID — 由 Yi 选填其一。

---

## About the Project *（富文本，英文主版）

> 以下为提交正文，可直接粘贴到富文本编辑器。

### The problem

AI agents are starting to buy services from other agents — data, signals, compute —
but there is no safe way to let them pay. Give an agent an unrestricted wallet and a
bug or a prompt injection can drain it. Require a human to approve every micropayment
and the whole agent economy stalls. What is missing is a payment rail where spending
authority is **bounded in advance** and **every payment leaves an auditable trail**.

### How MandateMesh works

MandateMesh implements the HSP (HashKey Smart Payment) pattern end-to-end on
HashKey Chain testnet:

1. **Mandate — authorize once, with hard bounds.** The buyer agent issues an
   EIP-712-signed *Payment Mandate*: who may be paid, a per-transaction cap
   (0.05 tUSDC), a total cap (0.5 tUSDC), an expiry (1 hour) and a task scope
   (`signal-purchase`). A standing authorization — never a blank cheque.
2. **x402 payment — pay per request, gaslessly.** The seller agent's API answers
   `402 Payment Required` with x402 payment requirements (scheme `exact`,
   network `eip155:133`). The buyer pays by signing an EIP-3009
   `TransferWithAuthorization` — no gas needed from the buyer.
3. **Settlement + on-chain receipt.** A facilitator playing the HSP Gateway role
   verifies *both* signatures (the mandate and the payment authorization), enforces
   the mandate caps and nonce freshness, settles the transfer on-chain, and writes a
   verifiable receipt to the `ReceiptRegistry` contract — one auditable record per
   paid task.
4. **The buyer puts what it bought to work.** The buyer is a trading agent: it pays
   for a trading signal (deterministic rule engine over the AMM's price action), then
   trades on the signal under hard-coded risk guardrails — per-trade cap
   (20 tUSDC), slippage limit (≤ 1%), and no trade at all on a FLAT signal.

A live dashboard renders mandates, settlements, receipts, pool state and agent
balances as they happen.

### Features

- EIP-712 Payment Mandate with per-tx cap, total cap, expiry and task scope
- x402 `exact` payments via gasless EIP-3009 authorizations (x402 v2 payload)
- Facilitator with dual-signature verification, cap enforcement and replay protection
- `ReceiptRegistry`: one verifiable on-chain receipt per paid task
- Signal-buying trading agent with code-level risk guardrails (cap / slippage / FLAT-skip)
- Live dashboard: balances, AMM pool, receipts and event feed, read straight from chain

### Tech stack

- **Contracts** (Solidity 0.8, compiled with solc): `TestUSD` (ERC-20 + EIP-3009),
  `TestHSK`, `ReceiptRegistry`, `MiniAMM` (constant-product pool)
- **Agents & facilitator**: Node.js + viem (EIP-712 signing, HTTP x402 flow)
- **Dashboard**: dependency-free Node HTTP server + vanilla JS, polling chain state
- **Network**: HashKey Chain testnet — chain ID 133, RPC `https://testnet.hsk.xyz`

### Live on HashKey Chain testnet

Contracts (explorer: https://testnet-explorer.hskchain.net):

| Contract | Address |
|---|---|
| TestUSD | `0xdc413625f9bbf464b0fe729fb209893d6f0f5a00` |
| TestHSK | `0x440f6eb3734a6589daab2f5f90571824087c5694` |
| ReceiptRegistry | `0x9127b5aa49096f721098653d0d6cf025a8a79796` |
| MiniAMM | `0x87ce6928d9bfa7521bfe22ed943a5940b33d7192` |

One full verified loop (2026-11-29): mandate registered → HTTP 402 → EIP-3009
settlement → receipt #0 written → LONG signal delivered → risk-capped swap of
20 tUSDC → 9.8716 tHSK → balances reconcile exactly (buyer 500 − 0.01 − 20 =
479.99 tUSDC). Every transaction link is in `evidence/TESTNET.md` in the repo,
and the demo video walks through a fresh run of the same loop.

### What is a stand-in, honestly

- **Facilitator**: our facilitator implements the HSP Gateway's verification
  contract (mandate signature + caps + payment authorization, then settle and
  receipt) as an equivalent local implementation. The official HSP Agentic
  Payment flow is a hosted MCP server whose merchant `app_key`/`app_secret` are
  issued by application; the mandate format and verification contract are
  identical, so swapping our facilitator for the official MCP gateway is an
  adapter change, not a redesign (roadmap item #1).
- **TestUSD**: a self-deployed ERC-20 + EIP-3009 token whose EIP-712 domain is
  exactly aligned with HashKey testnet USDC (`USD Coin` / `2`, 6 decimals),
  because no official testnet USDC address is published. Switching to the real
  testnet USDC is a one-address change.
- **MiniAMM**: a constant-product AMM standing in for HSKSwap (a Uniswap V3
  fork) because HSKSwap's testnet addresses are unpublished; the trading venue
  sits behind an adapter interface.

### Roadmap

1. Swap the local facilitator for the official HSP MCP Gateway once credentials
   are issued (same mandate/verification contract).
2. Point the payment token at the official testnet USDC address; adapt the
   trading venue to HSKSwap's SwapRouter02.
3. Multi-mandate budgets per agent team (hierarchical caps), receipt indexing
   for fleet-level audit, and mandate revocation hooks.

### Goal

Make agent spending *boringly safe*: authority that is bounded before the fact,
settlement that is verifiable after the fact, and an audit trail a human can
actually read. If agents are going to run an economy, this is the minimum
plumbing it should run on.

---

## About the Project（中文版，对照备用）

### 问题

AI Agent 之间开始互相购买服务——数据、信号、算力——但至今没有一条能放心让
Agent 自己付款的轨道。给 Agent 一个无限制的钱包，一个 bug 或一次提示注入就能
把钱包掏空；要求每一笔微支付都人工审批，Agent 经济又根本跑不起来。缺的是这样
一层支付轨道：**花钱的权限提前有界，每一笔付款都留下可审计的痕迹**。

### MandateMesh 如何运作

MandateMesh 在 HashKey Chain 测试网端到端实现了 HSP（HashKey Smart Payment）模式：

1. **Mandate——一次授权，硬性有界。** 买方 Agent 签发一份 EIP-712 签名的
   Payment Mandate：收款方、单笔上限（0.05 tUSDC）、总额上限（0.5 tUSDC）、
   有效期（1 小时）、任务范围（`signal-purchase`）。这是常设授权，但不是空白支票。
2. **x402 付款——按请求付费，买方免 gas。** 卖方 Agent 的 API 以
   `402 Payment Required` 返回 x402 付款要求（scheme `exact`，网络
   `eip155:133`）；买方签一份 EIP-3009 `TransferWithAuthorization` 即可付款，
   无需自己持有 gas。
3. **结算 + 链上回执。** Facilitator 扮演 HSP Gateway 角色：同时核验 Mandate
   签名与付款授权签名、检查限额与 nonce 未被重用，然后链上结算，并向
   `ReceiptRegistry` 合约写入一张可验证回执——每个付费任务一条可审计记录。
4. **买方把买到的信号用起来。** 买方是一个交易 Agent：它付费购买交易信号
   （基于 AMM 价格行为的确定性规则引擎），随后在代码级硬风控下按信号交易——
   单笔上限 20 tUSDC、滑点 ≤1%、FLAT 信号不交易。

实时看板同步呈现授权、结算、回执、池子状态与各 Agent 余额。

### 功能

- EIP-712 Payment Mandate：单笔上限 / 总额上限 / 有效期 / 任务范围
- x402 `exact` 付款：EIP-3009 免 gas 授权（x402 v2 载荷）
- Facilitator 双签名核验 + 限额执行 + 防重放
- `ReceiptRegistry`：每个付费任务一张可验证链上回执
- 买信号的交易 Agent：代码级硬风控（上限 / 滑点 / FLAT 跳过）
- 实时看板：余额、AMM 池、回执与事件流，全部直读链上

### 技术栈

- **合约**（Solidity 0.8，solc 编译）：`TestUSD`（ERC-20 + EIP-3009）、
  `TestHSK`、`ReceiptRegistry`、`MiniAMM`（恒定乘积池）
- **Agent 与 facilitator**：Node.js + viem（EIP-712 签名、HTTP x402 流程）
- **看板**：零依赖 Node HTTP 服务 + 原生 JS，轮询链上状态
- **网络**：HashKey Chain 测试网，Chain ID 133，RPC `https://testnet.hsk.xyz`

### 测试网实绩

合约地址与浏览器见英文版表格。2026-11-29 已完整验证一轮：Mandate 注册 →
HTTP 402 → EIP-3009 结算 → 回执 #0 写入 → LONG 信号交付 → 风控交易
20 tUSDC → 9.8716 tHSK → 余额精确对账（买方 500 − 0.01 − 20 = 479.99 tUSDC）。
全部交易链接见仓库 `evidence/TESTNET.md`；演示视频会再现场跑一轮同样的闭环。

### 如实说明（等价实现与替代组件）

- **Facilitator**：本项目的 facilitator 按 HSP Gateway 的核验契约（Mandate
  签名 + 限额 + 付款授权 → 结算 → 回执）做了等价实现。官方 HSP Agentic
  Payment 是托管 MCP Server，商户 `app_key`/`app_secret` 需申请发放；
  Mandate 格式与核验契约完全一致，切换到官方 MCP 网关只是适配层改动，
  不是重构（roadmap 第 1 项）。
- **TestUSD**：自部署的 ERC-20 + EIP-3009 代币，其 EIP-712 域与测试网真
  USDC 完全对齐（`USD Coin` / `2`，6 位小数）——因为官方未公布测试网 USDC
  地址。拿到官方地址后改一个地址即可切换。
- **MiniAMM**：恒定乘积 AMM，作为 HSKSwap（Uniswap V3 分叉）的替代——
  HSKSwap 测试网地址未公布；交易场所位于适配层之后。

### 路线图

1. 凭证发放后将本地 facilitator 换为官方 HSP MCP Gateway（同一核验契约）。
2. 付款代币切官方测试网 USDC；交易场所适配 HSKSwap SwapRouter02。
3. 多 Mandate 分级预算、回执索引与车队级审计、Mandate 撤销钩子。

### 目标

让 Agent 花钱变得「无聊地安全」：权限事前有界，结算事后可验，审计轨迹人类
可读。Agent 经济要跑起来，这是它至少应有的底层管道。

---

## 提交前待 Yi 本人补齐（本文件不代填）

1. **Video**：把 `out/mandatemesh-demo.mp4` 上传 Yi 的 YouTube 频道，拿链接填入。
2. **GitHub Repo**：仓库推送到 GitHub 后把链接填入 Links。
3. **Contact Info**：Telegram @用户名（必填）+ 备用联系方式（Discord/WhatsApp/微信 三选一）。
4. **最终提交**：两个赛道各提交一次（Track 单选），提交动作由 Yi 确认后执行。
