// Builds one self-contained dist/clawd.html. `node build.mjs --dev` writes .test/clawd.html with test hooks.
import { execSync } from 'node:child_process';
import { build } from 'esbuild';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const dev = process.argv.includes('--dev');
const out = dev ? '.test/clawd.html' : 'dist/clawd.html';

// The version baked into the bundle. On a release build CI passes the tag; a
// normal build takes the nearest tag. The update prompt compares this with
// GitHub's latest release, so a missing tag must never crash the build.
function appVersion() {
  const sources = [(process.env.CLAWD_VERSION || '').trim()];
  try {
    sources.push(
      execSync('git describe --tags --abbrev=0', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(),
    );
  } catch {}
  for (const source of sources) {
    const match = /^v?(\d+\.\d+\.\d+)$/.exec(source);
    if (match) return match[1];
  }
  return '0.0.0';
}
const version = appVersion();

const { outputFiles } = await build({
  entryPoints: ['src/main.js', 'src/style.css'],
  bundle: true,
  minify: true,
  format: 'iife',
  target: 'es2020',
  write: false,
  outdir: 'dist',
  loader: { '.woff2': 'dataurl' },
  define: { DEV: String(dev), __APP_VERSION__: JSON.stringify(version) },
});
const text = (ext) => outputFiles.find((f) => f.path.endsWith(ext)).text;

// Function replacers: the bundle contains `$&`-style text that a string replacement would expand.
const html = readFileSync('src/index.html', 'utf8')
  .replace('<!-- css -->', () => `<style>${text('.css')}</style>`)
  .replace('<!-- js -->', () => `<script>${text('.js').replace(/<\/script/gi, '<\\/script')}</script>`);

mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, html);
console.log(`${out}: ${(html.length / 1024).toFixed(0)} KB (v${version})`);
