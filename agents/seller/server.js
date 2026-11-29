// Seller / Service Agent — sells trading signals over an x402-gated API.
//
//   POST /api/mandates            register a signed Payment Mandate (HSP create_order analogue)
//   GET  /api/signal?mandateId&task   402 + payment requirements, or the signal once paid
//   GET  /health
import { createServer } from 'node:http';
import { keccak256, toBytes } from 'viem';
import { makeClients, loadDeployment, loadBuild } from '../../lib/config.js';
import { paymentRequirements, decodePaymentHeader, mandateId, taskIdOf } from '../../lib/mandate.js';
import { createFacilitator } from '../../facilitator/facilitator.js';
import { logEvent } from '../../lib/log.js';

const PORT = Number(process.env.PORT || 4021);
const PRICE = BigInt(process.env.SIGNAL_PRICE || '10000'); // 0.01 tUSDC

const sellerCtx = await makeClients('sellerAgent');
const facCtx = await makeClients('facilitator');
const { chainId } = sellerCtx;
const deployment = loadDeployment(chainId);
const facilitator = createFacilitator({ chainId, publicClient: facCtx.publicClient, walletClient: facCtx.walletClient, deployment });
const amm = loadBuild('MiniAMM');
const mandates = new Map(); // mandateId -> {mandate, signature}

function json(res, code, obj, headers = {}) {
  res.writeHead(code, { 'content-type': 'application/json', ...headers });
  res.end(JSON.stringify(obj, (_, v) => (typeof v === 'bigint' ? v.toString() : v)));
}

async function readBody(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
}

function reviveMandate(m) {
  return { ...m, perTxCap: BigInt(m.perTxCap), totalCap: BigInt(m.totalCap), expiry: BigInt(m.expiry) };
}

async function makeSignal(taskId) {
  const spot = await sellerCtx.publicClient.readContract({ address: deployment.contracts.MiniAMM, abi: amm.abi, functionName: 'spotPrice' });
  const block = await sellerCtx.publicClient.getBlockNumber();
  const driftBps = Number(BigInt(keccak256(toBytes(taskId + block.toString()))) % 300n) - 150; // deterministic pseudo-momentum in [-150, +149] bps
  const direction = driftBps > 30 ? 'LONG' : driftBps < -30 ? 'SHORT' : 'FLAT';
  return {
    taskId,
    pair: 'tHSK/tUSDC',
    refPrice: (Number(spot) / 1e18).toFixed(6),
    driftBps,
    direction,
    confidence: Math.min(95, 55 + Math.floor(Math.abs(driftBps) / 3)),
    venue: 'MiniAMM (HSKSwap testnet adapter target)',
    issuedAt: new Date().toISOString(),
  };
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://localhost:${PORT}`);
    if (url.pathname === '/health') return json(res, 200, { ok: true, chainId, seller: sellerCtx.address });

    if (req.method === 'POST' && url.pathname === '/api/mandates') {
      const { mandate: raw, signature } = await readBody(req);
      const mandate = reviveMandate(raw);
      await facilitator.verifyMandate(mandate, signature);
      const mId = mandateId(mandate);
      mandates.set(mId, { mandate, signature });
      logEvent('seller', 'mandate_registered', { mandateId: mId, buyer: mandate.buyer, perTxCap: mandate.perTxCap.toString(), totalCap: mandate.totalCap.toString() });
      return json(res, 200, { mandateId: mId });
    }

    if (req.method === 'GET' && url.pathname === '/api/signal') {
      const mId = url.searchParams.get('mandateId');
      const task = url.searchParams.get('task');
      if (!mId || !mandates.has(mId)) return json(res, 400, { error: 'unknown mandateId — POST /api/mandates first' });
      if (!task) return json(res, 400, { error: 'missing task param' });
      const { mandate } = mandates.get(mId);
      const requirements = paymentRequirements({ chainId, token: deployment.contracts.TestUSD, payTo: sellerCtx.address, amount: PRICE, mandateIdHex: mId, taskId: task });
      const paymentHeader = req.headers['x-payment'];
      if (!paymentHeader) {
        logEvent('seller', 'payment_required', { mandateId: mId, task, amount: PRICE.toString() });
        return json(res, 402, { x402Version: 2, error: 'Payment required', accepts: [requirements] });
      }
      const payload = decodePaymentHeader(paymentHeader);
      payload.mandateId = mId;
      payload.taskId = taskIdOf(task);
      const result = await facilitator.settle({ requirements, payload, mandate });
      const signal = await makeSignal(task);
      logEvent('seller', 'signal_delivered', { task, direction: signal.direction, settleTx: result.settleTx });
      return json(res, 200, { signal, receipt: { index: result.receiptIndex.toString(), settleTx: result.settleTx, receiptTx: result.receiptTx } }, { 'x-payment-response': result.settleTx });
    }

    return json(res, 404, { error: 'not found' });
  } catch (e) {
    logEvent('seller', 'error', { message: e.message });
    return json(res, 400, { error: e.message });
  }
});

server.listen(PORT, () => console.log(`seller agent on http://127.0.0.1:${PORT} (chain ${chainId}, price ${PRICE} atomic tUSDC)`));
