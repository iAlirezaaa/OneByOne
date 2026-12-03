import {createHash} from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { cp, mkdir, rm, readdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
await rm(path.join(root, 'dist'), { recursive: true, force: true });
await mkdir(path.join(root, 'dist'), { recursive: true });
await cp(path.join(root, 'public'), path.join(root, 'dist'), { recursive: true });
const manifest = JSON.parse(await readFile(path.join(root, 'public/manifest.webmanifest'), 'utf8'));
if (manifest.start_url !== './') throw new Error('PWA must work under a repository subpath.');
const {version,buildNumber} = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));
const commit = execFileSync('git', ['rev-parse', 'HEAD'], {cwd:root, encoding:'utf8'}).trim();
if (process.env.GITHUB_SHA && process.env.GITHUB_SHA !== commit) {
  throw new Error('Checkout does not match the workflow commit.');
}
await writeFile(path.join(root, 'dist/source-provenance.json'), JSON.stringify({repository:'https://github.com/iAlirezaaa/OneByOne', version, buildNumber, commit}, null, 2) + '\n');
await writeFile(path.join(root, 'dist/.nojekyll'), '');
const output = path.join(root,'dist');
async function collect(directory) {
  const files = [];
  for (const entry of await readdir(directory,{withFileTypes:true})) {
    const target = path.join(directory,entry.name);
    if (entry.isDirectory()) files.push(...await collect(target));
    else if (entry.isFile()) files.push(path.relative(output,target).split(path.sep).join('/'));
  }
  return files;
}
const checksums = [];
for (const name of (await collect(output)).sort()) {
  const hash = createHash('sha256').update(await readFile(path.join(output,name))).digest('hex');
  checksums.push(hash+'  '+name);
}
await writeFile(path.join(output,'SHA256SUMS'),checksums.join('\n')+'\n');
console.log('Built OneByOne in dist/ — no network dependencies.');
