/**
 * ng-online-docs: usage errors and --out safety (VitePress empties --out). All of them stop before VitePress
 * is loaded. The site itself is built and checked by `npm run demo:build` and `npm run demo:check`.
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, test } from 'node:test';

const BIN = join(import.meta.dirname, '..', 'ng-online-docs.mts');
const scratch = mkdtempSync(join(tmpdir(), 'ng-online-docs-'));
after(() => rmSync(scratch, { recursive: true, force: true }));

// A generated docs folder: its index.md is all ng-online-docs checks before VitePress.
const docs = join(scratch, 'agent-docs');
mkdirSync(docs);
writeFileSync(join(docs, 'index.md'), '# @acme/ui 1.0.0 — Public API\n');

const run = (...args: string[]) => {
  const r = spawnSync(process.execPath, [BIN, ...args], { cwd: scratch, encoding: 'utf8' });
  return { status: r.status, stdout: r.stdout, stderr: r.stderr };
};
const refused = (args: string[], message: RegExp) => {
  const r = run(...args);
  assert.equal(r.status, 2, r.stderr);
  assert.match(r.stderr, message);
};

describe('ng-online-docs', () => {
  test('--help', () => {
    const r = run('--help');
    assert.equal(r.status, 0);
    assert.match(r.stdout, /^Usage: ng-online-docs/);
  });

  test('usage errors: exit code 2', () => {
    refused(['--out', 'site'], /Missing --agent-docs <dir>/);
    refused(['--agent-docs', docs], /Missing --out <dir>/);
    refused(['--agent-docs', docs, '--dev', '--preview'], /choose one/);
    refused(['--agent-docs', docs, '--dev', '--port', 'abc'], /not a port number/);
    refused(['--agent-docs', docs, '--out', 'site', '--nope'], /Unknown option '--nope'/);
    refused(['--agent-docs', join(scratch, 'missing'), '--out', 'site'], /No index\.md in .*generate the docs first/);
    refused(['--agent-docs', docs, '--out', 'never-built', '--preview'], /No site built in/);
    refused(['--agent-docs', docs, '--out', 'site', '--logo', 'missing.svg'], /--logo missing\.svg: no such file/);
    refused(['--agent-docs', docs, '--out', 'site', '--logo', docs], /no such file/);
    refused(['--agent-docs', docs, '--out', 'site', '--logo', join(docs, 'index.md')], /not an image/);
    refused(['--agent-docs', docs, '--out', 'site', '--favicon', 'missing.ico'], /--favicon missing\.ico: no such file/);
    refused(['--agent-docs', docs, '--out', 'site', '--favicon', join(docs, 'index.md')], /not an image \(.*\.ico\)/);
  });

  // VitePress empties --out: a wrong one (dist/showcase/browser instead of …/docs) would delete an app.
  test('--out not built by ng-online-docs: refused, nothing deleted', () => {
    const app = join(scratch, 'app');
    mkdirSync(app);
    writeFileSync(join(app, 'index.html'), '<app-root></app-root>\n');
    refused(['--agent-docs', docs, '--out', app], /not empty and holds no site built by ng-online-docs/);
    assert.ok(existsSync(join(app, 'index.html')));
  });

  test('--out overlapping the docs or the current folder: refused', () => {
    refused(['--agent-docs', docs, '--out', docs], /it is the docs folder, or contains it/);
    refused(['--agent-docs', docs, '--out', scratch], /it is the docs folder, or contains it/);
    refused(['--agent-docs', docs, '--out', join(docs, 'site')], /it is inside the docs folder/);
    refused(['--agent-docs', docs, '--out', join(scratch, '..')], /docs folder, or contains it/);
    refused(['--agent-docs', docs, '--out', '.'], /docs folder, or contains it|current folder, or contains it/);
  });
});
