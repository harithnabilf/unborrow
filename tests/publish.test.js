// The live site is a copy made by one command, written in two places. These tests run it
// and check that everything the page loads is in the copy.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (name) => readFileSync(join(root, name), 'utf8');
const command = read('wrangler.toml').match(/^command = '''(.+)'''$/m)?.[1];

/** Files the page needs, found by following links, imports and url(...) from index.html. */
function loadedFiles(site) {
  const seen = new Set();
  const visit = (file) => {
    if (seen.has(file)) return;
    seen.add(file);
    if (!/\.(html|css|js)$/.test(file) || !existsSync(join(site, file))) return;
    const text = readFileSync(join(site, file), 'utf8');
    const found = file.endsWith('.html') ? text.matchAll(/\b(?:src|href)="([^"]+)"/g)
      : file.endsWith('.css') ? text.matchAll(/(?:url\(|@import )\s*["']?([^"')\s]+)/g)
        : text.matchAll(/(?:\bfrom|\bimport\(?)\s*['"](\.[^'"]+)['"]/g);
    for (const [, link] of found) {
      if (/^([a-z]+:|#|\/\/)/i.test(link)) continue;
      visit(relative(site, resolve(site, dirname(file), link.replace(/[?#].*$/, ''))).replaceAll('\\', '/'));
    }
  };
  visit('index.html');
  return [...seen];
}

test('GitHub Pages and Cloudflare copy the files with the same command', () => {
  assert.ok(command, 'wrangler.toml has a build command');
  assert.ok(read('.github/workflows/pages.yml').includes(command));
});

test('the published copy has everything the page loads, and nothing private', () => {
  const work = mkdtempSync(join(tmpdir(), 'unborrow-'));
  try {
    for (const name of readdirSync(root)) {
      if (!['node_modules', 'dist', 'submission', '.git'].includes(name)) cpSync(join(root, name), join(work, name), { recursive: true });
    }
    execSync(command, { cwd: work, stdio: 'pipe' });
    const site = join(work, 'dist');
    const files = loadedFiles(site);
    for (const file of ['styles.css', 'src/app.js', 'src/core.js', 'src/figures.js', 'src/outputs.js']) assert.ok(files.includes(file), `found ${file}`);
    assert.ok(files.some((file) => file.endsWith('.woff2')), 'found the fonts');
    for (const file of files) assert.ok(existsSync(join(site, file)), `${file} is loaded by the page but not published`);
    for (const name of ['tests', 'tools', 'worker', 'submission', 'wrangler.toml', '.env.example', 'package.json']) assert.ok(!existsSync(join(site, name)), `${name} should not be published`);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});
