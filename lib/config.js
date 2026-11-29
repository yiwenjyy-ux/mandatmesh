// Shared config: chain, wallets (kept OUTSIDE the repo), deployment addresses.
import { readFileSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createPublicClient, createWalletClient, http, defineChain } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';

export const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export const PRIVATE_DIR = process.env.HSK_PRIVATE_DIR || join(homedir(), 'workspace/hsk-hackathon-private');
export const RPC_URL = process.env.HSK_RPC || 'https://testnet.hsk.xyz';
export const EXPLORER = 'https://testnet-explorer.hskchain.net';

export function loadWallets() {
  const p = join(PRIVATE_DIR, 'wallets.json');
  if (!existsSync(p)) throw new Error(`wallets file missing: ${p}`);
  const data = JSON.parse(readFileSync(p, 'utf8'));
  const out = {};
  for (const [role, w] of Object.entries(data.wallets)) out[role] = { ...w, account: privateKeyToAccount(w.privateKey) };
  return out;
}

export async function makeClients(role) {
  const wallets = loadWallets();
  const w = wallets[role];
  if (!w) throw new Error(`unknown wallet role ${role}`);
  const tmp = createPublicClient({ transport: http(RPC_URL) });
  const chainId = await tmp.getChainId();
  const chain = defineChain({
    id: chainId,
    name: chainId === 133 ? 'HashKey Chain Testnet' : `chain-${chainId}`,
    nativeCurrency: { name: 'HSK', symbol: 'HSK', decimals: 18 },
    rpcUrls: { default: { http: [RPC_URL] } },
    blockExplorers: { default: { name: 'explorer', url: EXPLORER } },
  });
  const publicClient = createPublicClient({ chain, transport: http(RPC_URL) });
  const walletClient = createWalletClient({ chain, transport: http(RPC_URL), account: w.account });
  return { chain, chainId, publicClient, walletClient, account: w.account, address: w.address };
}

export function deploymentPath(chainId) {
  return join(root, 'deployments', `${chainId}.json`);
}

export function loadDeployment(chainId) {
  const p = deploymentPath(chainId);
  if (!existsSync(p)) throw new Error(`no deployment for chain ${chainId} at ${p} — run scripts/deploy.js first`);
  return JSON.parse(readFileSync(p, 'utf8'));
}

export function loadBuild(name) {
  return JSON.parse(readFileSync(join(root, 'build', `${name}.json`), 'utf8'));
}
