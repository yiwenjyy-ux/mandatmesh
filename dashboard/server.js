// Dashboard — renders the whole loop: mandates, settlements, receipts,
// AMM state and agent balances. Serves a static page + /api/state.
import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { formatUnits } from 'viem';
import { makeClients, loadDeployment, loadBuild, root } from '../lib/config.js';
import { EVENTS_FILE } from '../lib/log.js';

const PORT = Number(process.env.PORT || 4030);
const probe = await makeClients('deployer'); // read-only use
const { chainId, publicClient } = probe;
const deployment = loadDeployment(chainId);
const usd = loadBuild('TestUSD');
const hsk = loadBuild('TestHSK');
const amm = loadBuild('MiniAMM');
const registry = loadBuild('ReceiptRegistry');
const html = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'index.html'), 'utf8');

async function state() {
  const bal = (token, abi, addr, dec) =>
    publicClient.readContract({ address: token, abi, functionName: 'balanceOf', args: [addr] }).then((v) => formatUnits(v, dec));
  const [buyerUsd, buyerHsk, sellerUsd, reserveA, reserveB, spot, receiptCount] = await Promise.all([
    bal(deployment.contracts.TestUSD, usd.abi, deployment.agents.buyer, 6),
    bal(deployment.contracts.TestHSK, hsk.abi, deployment.agents.buyer, 18),
    bal(deployment.contracts.TestUSD, usd.abi, deployment.agents.seller, 6),
    publicClient.readContract({ address: deployment.contracts.MiniAMM, abi: amm.abi, functionName: 'reserveA' }),
    publicClient.readContract({ address: deployment.contracts.MiniAMM, abi: amm.abi, functionName: 'reserveB' }),
    publicClient.readContract({ address: deployment.contracts.MiniAMM, abi: amm.abi, functionName: 'spotPrice' }),
    publicClient.readContract({ address: deployment.contracts.ReceiptRegistry, abi: registry.abi, functionName: 'receiptCount' }),
  ]);
  const receipts = [];
  for (let i = Math.max(0, Number(receiptCount) - 5); i < Number(receiptCount); i++) {
    const r = await publicClient.readContract({ address: deployment.contracts.ReceiptRegistry, abi: registry.abi, functionName: 'getReceipt', args: [BigInt(i)] });
    receipts.push({ index: i, mandateId: r.mandateId, taskId: r.taskId, payer: r.payer, payee: r.payee, amount: formatUnits(r.amount, 6), timestamp: new Date(Number(r.timestamp) * 1000).toISOString() });
  }
  const events = existsSync(EVENTS_FILE) ? readFileSync(EVENTS_FILE, 'utf8').trim().split('\n').slice(-40).map((l) => JSON.parse(l)) : [];
  return {
    chainId,
    contracts: deployment.contracts,
    agents: deployment.agents,
    balances: { buyerUsd, buyerHsk, sellerUsd },
    amm: { reserveA: formatUnits(reserveA, 18), reserveB: formatUnits(reserveB, 6), spot: (Number(spot) / 1e18).toFixed(6) },
    receiptCount: receiptCount.toString(),
    receipts,
    events,
  };
}

createServer(async (req, res) => {
  if (req.url === '/api/state') {
    try {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify(await state()));
    } catch (e) {
      res.writeHead(500, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: e.message }));
    }
  } else {
    res.writeHead(200, { 'content-type': 'text/html' });
    res.end(html);
  }
}).listen(PORT, () => console.log(`dashboard on http://127.0.0.1:${PORT} (chain ${chainId})`));
