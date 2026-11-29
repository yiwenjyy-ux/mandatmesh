// One-command local end-to-end demo:
//   ganache (chain 13337, our 4 test wallets pre-funded)
//   -> deploy + seed -> seller server -> buyer agent run -> evidence log
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEther } from 'viem';
import Ganache from 'ganache';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const walletsFile = JSON.parse(readFileSync(join(process.env.HOME, 'workspace/hsk-hackathon-private/wallets.json'), 'utf8'));
const accounts = Object.values(walletsFile.wallets).map((w) => ({ secretKey: w.privateKey, balance: '0x' + parseEther('100').toString(16) }));

const server = Ganache.server({ wallet: { accounts }, chain: { chainId: 13337 }, logging: { quiet: true } });
await server.listen(8546);
const RPC = 'http://127.0.0.1:8546';
console.log(`ganache up at ${RPC} (chain 13337)`);

const env = { ...process.env, HSK_RPC: RPC, PATH: process.env.PATH };
const transcript = [];
function run(cmd, args, opts = {}) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { cwd: root, env, ...opts });
    let out = '';
    p.stdout.on('data', (d) => { out += d; process.stdout.write(d); });
    p.stderr.on('data', (d) => { out += d; process.stderr.write(d); });
    p.on('close', (code) => { transcript.push(`$ ${cmd} ${args.join(' ')}\n${out}`); code === 0 ? resolve(out) : reject(new Error(`${cmd} exited ${code}`)); });
    if (opts.detachedOk) resolve(out);
  });
}
function runBg(cmd, args) {
  const p = spawn(cmd, args, { cwd: root, env });
  p.stdout.on('data', (d) => process.stdout.write(`[bg] ${d}`));
  p.stderr.on('data', (d) => process.stderr.write(`[bg] ${d}`));
  return p;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let seller;
try {
  await run('node', ['scripts/compile.js']);
  await run('node', ['scripts/deploy.js']);
  seller = runBg('node', ['agents/seller/server.js']);
  for (let i = 0; i < 30; i++) {
    try { const r = await fetch('http://127.0.0.1:4021/health'); if (r.ok) break; } catch {}
    await sleep(500);
  }
  await run('node', ['agents/buyer/agent.js']);
  console.log('\nLOCAL DEMO COMPLETE');
} finally {
  if (seller) seller.kill();
  await server.close();
  mkdirSync(join(root, 'evidence'), { recursive: true });
  const f = join(root, 'evidence', `local-demo-${new Date().toISOString().replace(/[:.]/g, '-')}.log`);
  writeFileSync(f, transcript.join('\n---\n'));
  console.log(`transcript saved: ${f}`);
}
