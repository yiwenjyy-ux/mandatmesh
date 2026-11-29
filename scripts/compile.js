// Compile all contracts with solc-js into build/<Name>.json {abi, bytecode}
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import solc from 'solc';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const contractsDir = join(root, 'contracts');
const buildDir = join(root, 'build');
mkdirSync(buildDir, { recursive: true });

const sources = {};
for (const f of readdirSync(contractsDir).filter((x) => x.endsWith('.sol'))) {
  sources[f] = { content: readFileSync(join(contractsDir, f), 'utf8') };
}

const input = {
  language: 'Solidity',
  sources,
  settings: {
    optimizer: { enabled: true, runs: 200 },
    outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object'] } },
  },
};

const output = JSON.parse(solc.compile(JSON.stringify(input)));
if (output.errors) {
  for (const e of output.errors) {
    console.log(e.severity.toUpperCase(), e.formattedMessage.trim());
    if (e.severity === 'error') process.exitCode = 1;
  }
}
if (process.exitCode) process.exit(1);

for (const [file, contracts] of Object.entries(output.contracts)) {
  for (const [name, c] of Object.entries(contracts)) {
    writeFileSync(join(buildDir, `${name}.json`), JSON.stringify({ abi: c.abi, bytecode: '0x' + c.evm.bytecode.object }, null, 2));
    console.log(`compiled ${file}:${name} -> build/${name}.json (${c.evm.bytecode.object.length / 2} bytes)`);
  }
}
