// Deploy TestUSD, TestHSK, ReceiptRegistry, MiniAMM and seed the demo pair.
// Works against any RPC in HSK_RPC (HSK testnet 133, or local ganache).
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { parseUnits } from 'viem';
import { makeClients, loadBuild, loadWallets, root, EXPLORER } from '../lib/config.js';
import { logEvent } from '../lib/log.js';

const { chainId, publicClient, walletClient, address: deployer } = await makeClients('deployer');
const wallets = loadWallets();
console.log(`deploying on chain ${chainId} from ${deployer}`);

async function deploy(name, args = []) {
  const { abi, bytecode } = loadBuild(name);
  const hash = await walletClient.deployContract({ abi, bytecode, args });
  const rc = await publicClient.waitForTransactionReceipt({ hash });
  console.log(`${name}: ${rc.contractAddress} (tx ${hash})`);
  logEvent('deploy', 'contract', { name, address: rc.contractAddress, tx: hash, chainId });
  return { address: rc.contractAddress, abi };
}

const usd = await deploy('TestUSD');
const hsk = await deploy('TestHSK');
const registry = await deploy('ReceiptRegistry');
const amm = await deploy('MiniAMM', [hsk.address, usd.address]);

async function write(address, abi, functionName, args) {
  const hash = await walletClient.writeContract({ address, abi, functionName, args });
  await publicClient.waitForTransactionReceipt({ hash });
  return hash;
}

// Seed liquidity: 1000 tHSK / 2000 tUSDC -> spot 2.00 USDC per HSK
await write(hsk.address, hsk.abi, 'mint', [deployer, parseUnits('10000', 18)]);
await write(usd.address, usd.abi, 'mint', [deployer, parseUnits('100000', 6)]);
await write(hsk.address, hsk.abi, 'approve', [amm.address, parseUnits('1000', 18)]);
await write(usd.address, usd.abi, 'approve', [amm.address, parseUnits('2000', 6)]);
await write(amm.address, amm.abi, 'addLiquidity', [parseUnits('1000', 18), parseUnits('2000', 6)]);
console.log('liquidity seeded: 1000 tHSK / 2000 tUSDC');

// Fund the agents from the deployer's test balances
await write(usd.address, usd.abi, 'transfer', [wallets.buyerAgent.address, parseUnits('500', 6)]);
await write(hsk.address, hsk.abi, 'transfer', [wallets.buyerAgent.address, parseUnits('100', 18)]);
await write(usd.address, usd.abi, 'transfer', [wallets.sellerAgent.address, parseUnits('10', 6)]);
console.log(`funded buyer ${wallets.buyerAgent.address} with 500 tUSDC + 100 tHSK; seller with 10 tUSDC`);

const spot = await publicClient.readContract({ address: amm.address, abi: amm.abi, functionName: 'spotPrice' });
console.log(`AMM spot price (1e18-scaled): ${spot}`);

const deployment = {
  network: chainId === 133 ? 'hashkey-testnet' : `chain-${chainId}`,
  chainId,
  rpc: process.env.HSK_RPC || 'https://testnet.hsk.xyz',
  explorer: EXPLORER,
  contracts: { TestUSD: usd.address, TestHSK: hsk.address, ReceiptRegistry: registry.address, MiniAMM: amm.address },
  agents: { deployer, buyer: wallets.buyerAgent.address, seller: wallets.sellerAgent.address, facilitator: wallets.facilitator.address },
  seededAt: new Date().toISOString(),
};
mkdirSync(join(root, 'deployments'), { recursive: true });
const out = join(root, 'deployments', `${chainId}.json`);
writeFileSync(out, JSON.stringify(deployment, null, 2));
console.log(`deployment written: ${out}`);
