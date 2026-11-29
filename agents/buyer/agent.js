// Buyer / Trading Agent — buys signals via HSP-style mandate + x402,
// then trades on the AMM under hard risk guardrails.
//
//   mandate (signed, capped) -> 402 -> EIP-3009 authorization ->
//   facilitator settles -> signal -> risk check -> swap -> log
import { randomBytes } from 'node:crypto';
import { keccak256, parseUnits, formatUnits } from 'viem';
import { makeClients, loadDeployment, loadBuild } from '../../lib/config.js';
import {
  MANDATE_TYPES,
  mandateDomain,
  mandateId,
  scopeHash,
  TRANSFER_WITH_AUTHORIZATION_TYPES,
  tokenDomain,
  encodePaymentHeader,
} from '../../lib/mandate.js';
import { logEvent } from '../../lib/log.js';

const SELLER_URL = process.env.SELLER_URL || 'http://127.0.0.1:4021';
const MAX_TRADE_USD = parseUnits(process.env.MAX_TRADE_USD || '20', 6); // risk cap per trade
const MAX_SLIPPAGE_BPS = 100n; // 1%

const ctx = await makeClients('buyerAgent');
const { chainId, publicClient, walletClient, address: buyer } = ctx;
const deployment = loadDeployment(chainId);
const seller = deployment.agents.seller;
const usd = loadBuild('TestUSD');
const hsk = loadBuild('TestHSK');
const amm = loadBuild('MiniAMM');

const bal = async (tokenAddr, abi) => publicClient.readContract({ address: tokenAddr, abi, functionName: 'balanceOf', args: [buyer] });
console.log(`buyer ${buyer} on chain ${chainId}: ${formatUnits(await bal(deployment.contracts.TestUSD, usd.abi), 6)} tUSDC, ${formatUnits(await bal(deployment.contracts.TestHSK, hsk.abi), 18)} tHSK`);

// 1) Issue + sign the Payment Mandate (bounded standing authorization)
const now = Math.floor(Date.now() / 1000);
const mandate = {
  buyer,
  seller,
  token: deployment.contracts.TestUSD,
  perTxCap: parseUnits('0.05', 6),
  totalCap: parseUnits('0.5', 6),
  expiry: BigInt(now + 3600),
  taskScope: scopeHash('signal-purchase'),
  nonce: keccak256(randomBytes(32)),
};
const mandateSignature = await walletClient.signTypedData({
  domain: mandateDomain(chainId, deployment.contracts.ReceiptRegistry),
  types: MANDATE_TYPES,
  primaryType: 'PaymentMandate',
  message: mandate,
});
const reg = await fetch(`${SELLER_URL}/api/mandates`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ mandate, signature: mandateSignature }, (_, v) => (typeof v === 'bigint' ? v.toString() : v)),
}).then((r) => r.json());
if (!reg.mandateId) throw new Error(`mandate registration failed: ${JSON.stringify(reg)}`);
const mId = reg.mandateId;
console.log(`mandate registered: ${mId} (local id check: ${mandateId(mandate) === mId})`);
logEvent('buyer', 'mandate_issued', { mandateId: mId, perTxCap: mandate.perTxCap.toString(), totalCap: mandate.totalCap.toString() });

// 2) Request the paid signal -> expect HTTP 402
const task = `signal-${Date.now()}`;
const first = await fetch(`${SELLER_URL}/api/signal?mandateId=${mId}&task=${task}`);
console.log(`first request status: ${first.status} (expect 402)`);
const body402 = await first.json();
const req0 = body402.accepts[0];
console.log('payment requirements:', JSON.stringify(req0));

// 3) Sign the EIP-3009 authorization (x402 exact payload) and pay
const authorization = {
  from: buyer,
  to: req0.payTo,
  value: BigInt(req0.amount),
  validAfter: BigInt(now - 60),
  validBefore: BigInt(now + 110),
  nonce: keccak256(randomBytes(32)),
};
const signature = await walletClient.signTypedData({
  domain: tokenDomain({ chainId, token: req0.asset }),
  types: TRANSFER_WITH_AUTHORIZATION_TYPES,
  primaryType: 'TransferWithAuthorization',
  message: authorization,
});
const payload = {
  x402Version: 2,
  scheme: req0.scheme,
  network: req0.network,
  payload: {
    signature,
    authorization: { ...authorization, value: authorization.value.toString(), validAfter: authorization.validAfter.toString(), validBefore: authorization.validBefore.toString() },
  },
};
const paid = await fetch(`${SELLER_URL}/api/signal?mandateId=${mId}&task=${task}`, { headers: { 'x-payment': encodePaymentHeader(payload) } });
const result = await paid.json();
if (!paid.ok) throw new Error(`paid request failed: ${JSON.stringify(result)}`);
console.log('signal received:', JSON.stringify(result.signal));
console.log('receipt:', JSON.stringify(result.receipt));
logEvent('buyer', 'signal_received', { task, direction: result.signal.direction, settleTx: result.receipt.settleTx, receiptIndex: result.receipt.index });

// 4) Risk-checked trade on the signal
const signal = result.signal;
const reserves = await Promise.all([
  publicClient.readContract({ address: deployment.contracts.MiniAMM, abi: amm.abi, functionName: 'reserveA' }),
  publicClient.readContract({ address: deployment.contracts.MiniAMM, abi: amm.abi, functionName: 'reserveB' }),
]);
async function swap(tokenInAddr, tokenInAbi, amountIn, reserveIn, reserveOut) {
  const out = await publicClient.readContract({ address: deployment.contracts.MiniAMM, abi: amm.abi, functionName: 'getAmountOut', args: [amountIn, reserveIn, reserveOut] });
  const minOut = (out * (10000n - MAX_SLIPPAGE_BPS)) / 10000n;
  const ap = await walletClient.writeContract({ address: tokenInAddr, abi: tokenInAbi, functionName: 'approve', args: [deployment.contracts.MiniAMM, amountIn] });
  await publicClient.waitForTransactionReceipt({ hash: ap });
  const tx = await walletClient.writeContract({ address: deployment.contracts.MiniAMM, abi: amm.abi, functionName: 'swap', args: [tokenInAddr, amountIn, minOut] });
  await publicClient.waitForTransactionReceipt({ hash: tx });
  return { tx, amountOut: out };
}

if (signal.direction === 'LONG') {
  const amountIn = MAX_TRADE_USD;
  const r = await swap(deployment.contracts.TestUSD, usd.abi, amountIn, reserves[1], reserves[0]);
  logEvent('buyer', 'trade_executed', { side: 'BUY tHSK', amountIn: amountIn.toString(), quotedOut: r.amountOut.toString(), tx: r.tx });
  console.log(`LONG: swapped ${formatUnits(amountIn, 6)} tUSDC -> ~${formatUnits(r.amountOut, 18)} tHSK (tx ${r.tx})`);
} else if (signal.direction === 'SHORT') {
  // sell a tUSDC-equivalent slice of tHSK: amountIn(HSK) ~= MAX_TRADE_USD / price
  const spot = await publicClient.readContract({ address: deployment.contracts.MiniAMM, abi: amm.abi, functionName: 'spotPrice' });
  const amountIn = (MAX_TRADE_USD * 10n ** 30n) / spot; // USD atomic (1e6) -> HSK atomic (1e18) at spot (price*1e18); capped by balance below
  const hskBal = await bal(deployment.contracts.TestHSK, hsk.abi);
  const sellAmt = amountIn < hskBal ? amountIn : hskBal;
  if (sellAmt > 0n) {
    const r = await swap(deployment.contracts.TestHSK, hsk.abi, sellAmt, reserves[0], reserves[1]);
    logEvent('buyer', 'trade_executed', { side: 'SELL tHSK', amountIn: sellAmt.toString(), quotedOut: r.amountOut.toString(), tx: r.tx });
    console.log(`SHORT: swapped ${formatUnits(sellAmt, 18)} tHSK -> ~${formatUnits(r.amountOut, 6)} tUSDC (tx ${r.tx})`);
  } else console.log('SHORT signal but no tHSK balance — trade skipped by risk module');
} else {
  logEvent('buyer', 'trade_skipped', { reason: 'FLAT signal' });
  console.log('FLAT signal — no trade (risk module: no edge, no action)');
}

console.log(`buyer after: ${formatUnits(await bal(deployment.contracts.TestUSD, usd.abi), 6)} tUSDC, ${formatUnits(await bal(deployment.contracts.TestHSK, hsk.abi), 18)} tHSK`);
console.log('buyer agent run complete');
