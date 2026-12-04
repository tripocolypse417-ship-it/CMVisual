import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Static guard only. Does not claim that external tools, transitive packages,
// runtime network access or deployed services have been fully audited.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const forbidden = /(?:superpowers|superuser|super[-_]?agent|@super\/|@playwright\/|playwright|puppeteer|selenium|webdriver|chrome[-_ ]remote[-_ ]control)/i;
const credential = /\b(?:SUPER_API_KEY|SUPER_API_TOKEN|SUPERPOWERS_API_KEY|SUPERPOWERS_API_TOKEN|SUPERUSER_API_KEY|SUPERUSER_API_TOKEN)\b/i;
const endpoint = /https?:\/\/(?:[a-z0-9-]+\.)*(?:superpowers\.ai|superuser\.com|super\.ai)\b/i;
function flagged(text) { return credential.test(text) || endpoint.test(text); }
assert.equal(forbidden.test('@playwright/mcp'), true);
assert.equal(forbidden.test('react'), false);
assert.equal(flagged('process.env.SUPER_API_KEY'), true);
assert.equal(flagged('navigator.getGamepads()'), false);
const manifest = JSON.parse(await readFile(path.join(root,'package.json'),'utf8'));
for (const section of ['dependencies','devDependencies','optionalDependencies','peerDependencies']) {
  for (const name of Object.keys(manifest[section] ?? {})) {
    assert.ok(!forbidden.test(name), 'Prohibited direct dependency: '+name);
  }
}
const mcp = JSON.parse(await readFile(path.join(root,'.mcp.json'),'utf8'));
assert.deepEqual(mcp.mcpServers, {}, 'Required MCP configuration must remain empty');
const findings=[];
let checked=0;
async function walk(dir) {
  for (const item of await readdir(path.join(root,dir),{withFileTypes:true})) {
    const relative=path.join(dir,item.name);
    if (item.isDirectory()) {
      if (!['node_modules','build','dist','.gradle','.git'].includes(item.name)) await walk(relative);
    } else if (item.isFile() && /\.(?:js|jsx|mjs|cjs|ts|tsx|json|jsonc|yml|yaml|kt|java|gradle|xml|sh|py)$/i.test(item.name)) {
      if (relative === 'scripts/test-super-free.mjs' || relative === '.github/workflows/super-free-guard.yml') continue;
      checked++;
      const lines=(await readFile(path.join(root,relative),'utf8')).split(/\r?\n/);
      for(let i=0;i<lines.length;i++) {
        // Report location only: never print possible credential values.
        if(flagged(lines[i]) || (/^\s*(?:import|export|.*require\(|.*import\(|.*uses:|.*run:)/.test(lines[i]) && forbidden.test(lines[i]))) findings.push(relative+':'+(i+1));
      }
    }
  }
}
for(const dir of ['src','scripts','.github/workflows','android']) {
  try { await walk(dir); } catch(e) { if(e.code!=='ENOENT') throw e; }
}
assert.deepEqual(findings, [], 'Review prohibited service references at listed locations');
console.log('Super-free static guard passed; '+checked+' files checked. No runtime or deployment claim.');
