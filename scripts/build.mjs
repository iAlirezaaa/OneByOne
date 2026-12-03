import { execFileSync } from 'node:child_process';
import { cp, mkdir, rm, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
await rm(path.join(root, 'dist'), { recursive: true, force: true });
await mkdir(path.join(root, 'dist'), { recursive: true });
await cp(path.join(root, 'public'), path.join(root, 'dist'), { recursive: true });
const manifest = JSON.parse(await readFile(path.join(root, 'public/manifest.webmanifest'), 'utf8'));
if (manifest.start_url !== './') throw new Error('PWA must work under a repository subpath.');
const {version} = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));
const commit = execFileSync('git', ['rev-parse', 'HEAD'], {cwd:root, encoding:'utf8'}).trim();
if (process.env.GITHUB_SHA && process.env.GITHUB_SHA !== commit) {
  throw new Error('Checkout does not match the workflow commit.');
}
await writeFile(path.join(root, 'dist/source-provenance.json'), JSON.stringify({repository:'https://github.com/iAlirezaaa/OneByOne', version, commit}, null, 2) + '\n');
await writeFile(path.join(root, 'dist/.nojekyll'), '');
console.log('Built OneByOne in dist/ — no network dependencies.');
