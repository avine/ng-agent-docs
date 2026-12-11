// Checks the site built by `npm run demo:build` (CI runs both), for what the build alone does not catch:
// the protections of lib/site-config.mts that rely on VitePress internals. If a VitePress update breaks
// them, the build still succeeds, but the pages are wrong.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const dist = join(import.meta.dirname, '..', 'demo', 'online-docs');
if (!existsSync(dist)) {
  console.error(`No site in ${dist}: run \`npm run demo:build\` first.`);
  process.exit(1);
}
const read = (page: string) => readFileSync(join(dist, page), 'utf8');

const checks: [string, () => boolean][] = [
  // v-pre on every page (md.render wrapped): Vue would evaluate it, and show 0.
  [
    'an Angular interpolation is shown as is',
    () => read('api/format/FxInitialsPipe.html').includes('<code>{{ value | fxInitials }}</code>'),
  ],
  // VITE_EXTRA_EXTENSIONS: VitePress would link to a page, tokens.scss.html.
  [
    'a link to a file that is not a page keeps its extension',
    () => /href="[^"]*theming\/tokens\.scss"/.test(read('extra-docs/index.html')),
  ],
  // buildEnd copies the source folder.
  ['the raw .md pages are next to the HTML', () => existsSync(join(dist, 'api', 'core', 'round.md'))],
  // --logo, without --favicon: copied from the public folder (vite.publicDir), shown in the navigation
  // bar, and the icon of the tabs.
  [
    'the logo is copied and shown',
    () => existsSync(join(dist, 'logo.svg')) && /<img[^>]*class="[^"]*logo[^"]*"[^>]*src="\/logo\.svg"|<img[^>]*src="\/logo\.svg"[^>]*class="[^"]*logo/.test(read('index.html')),
  ],
  ['the logo is the favicon', () => read('index.html').includes('<link rel="icon" href="/logo.svg">')],
];

const failed = checks.filter(([, check]) => !check());
for (const [name] of failed) console.error(`✗ ${name}`);
console.log(`VitePress site check: ${checks.length - failed.length}/${checks.length} OK`);
process.exit(failed.length ? 1 : 0);
