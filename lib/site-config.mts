/**
 * The VitePress configuration of the website, for ng-online-docs: it writes a configuration file that
 * imports this module, in a cache folder, and runs VitePress on it. Bundled on its own (dist/lib/
 * site-config.mjs), because VitePress loads it: it must not run the command.
 *
 * Imports only VitePress types: nothing from VitePress at run time.
 */
import { cpSync, existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { DefaultTheme, UserConfig } from 'vitepress';

export interface SiteOptions {
  /** The generated docs folder, absolute. */
  docs: string;
  /** Where the site is written, absolute. */
  out: string;
  /** The path the site is served under, with leading and trailing slashes: '/docs/'. */
  base: string;
  /** Default: the package name, from the heading of the generated index.md. */
  title?: string | undefined;
  /** A folder the site serves at its root, absolute: the build copies it in `out`. Holds the images. */
  publicDir?: string | undefined;
  /** An image of `publicDir`, by name, shown before the title. */
  logo?: string | undefined;
  /** An image of `publicDir`, by name, the icon of the browser tabs. Default: `logo`. */
  favicon?: string | undefined;
}

/**
 * Written in --out as soon as VitePress has emptied it and written its first files: a folder that has it
 * may be wiped by the next build, even when this one failed or was interrupted.
 */
export const SITE_MARKER = '.ng-online-docs';

export function siteConfig({
  docs,
  out,
  base,
  title: givenTitle,
  publicDir,
  logo,
  favicon = logo,
}: SiteOptions): UserConfig<DefaultTheme.Config> {
  // The text of the first `# ` heading of a page, without backticks.
  const heading = (file: string) =>
    /^# (.+)$/m.exec(readFileSync(file, 'utf8'))?.[1]?.replaceAll('`', '') ?? file;
  // `api/core/index.md` -> `/api/core/`, `api/core/round.md` -> `/api/core/round`.
  const route = (path: string) => '/' + path.replace(/(^|\/)index\.md$/, '$1').replace(/\.md$/, '');
  // The entries of a folder of the docs: none when it does not exist (a library without exports has no api/).
  const entries = (dir: string) =>
    existsSync(join(docs, dir)) ? readdirSync(join(docs, dir), { withFileTypes: true }) : [];
  const pages = (dir: string) =>
    entries(dir)
      .filter((d) => d.isFile() && d.name.endsWith('.md') && d.name !== 'index.md')
      .map((d) => d.name)
      .sort();
  const subDirs = (dir: string) =>
    entries(dir)
      .filter((d) => d.isDirectory())
      .map((d) => `${dir}/${d.name}`)
      .sort();
  const symbolItems = (dir: string) =>
    pages(dir).map((p) => ({ text: p.slice(0, -3), link: route(`${dir}/${p}`) }));

  // One group per entry point: a folder of api/ with an index.md (several entry points), or api/ itself.
  const entryPointGroups = (dir: string): DefaultTheme.SidebarItem[] => [
    ...(existsSync(join(docs, dir, 'index.md'))
      ? [
          {
            text: heading(join(docs, dir, 'index.md')),
            link: route(`${dir}/index.md`),
            collapsed: true,
            items: symbolItems(dir),
          },
        ]
      : pages(dir).length // a single entry point: its pages are directly in api/
        ? [{ text: 'API', items: symbolItems(dir) }]
        : []),
    ...subDirs(dir).flatMap(entryPointGroups),
  ];
  // The hand-written docs copied by --extra-docs, by heading.
  const guideItems = (dir: string): DefaultTheme.SidebarItem[] => [
    ...pages(dir).map((p) => ({ text: heading(join(docs, dir, p)), link: route(`${dir}/${p}`) })),
    ...subDirs(dir).flatMap(guideItems),
  ];

  // The protections below rely on VitePress internals (VITE_EXTRA_EXTENSIONS, v-pre, buildEnd): a VitePress
  // update can break them and the build still succeed. test/vitepress-site.mts checks them on a built site.

  // The extensions of the files that are not pages (a guide's tokens.scss). VitePress turns a link to an
  // extension it does not know into a link to a page (tokens.scss.html): declare them.
  const assetExtensions = (readdirSync(docs, { recursive: true, encoding: 'utf8' }) as string[])
    .map((path) => /\.(\w+)$/.exec(path)?.[1])
    .filter((ext): ext is string => !!ext && ext !== 'md');
  process.env['VITE_EXTRA_EXTENSIONS'] = [...new Set(assetExtensions)].join(',');

  const title = givenTitle ?? heading(join(docs, 'index.md')).replace(/ — .*$/, '');

  return {
    base,
    srcDir: docs,
    outDir: out,
    title,
    description: `${title} API documentation`,
    // VitePress prefixes the links of the pages with `base`, not those of `head`.
    head: favicon ? [['link', { rel: 'icon', href: `${base}${favicon}` }]] : [],
    markdown: {
      // The pages are Markdown, not Vue templates, and JSDoc text is copied as is: a type in prose
      // (FxFieldBase<Date>) must stay text, not become an unclosed <Date> element.
      html: false,
      // Nor must Vue evaluate an Angular interpolation (`{{ value | fxInitials }}`): v-pre on every page.
      config: (md) => {
        const render = md.render.bind(md);
        md.render = (source, env) => `<div v-pre>${render(source, env)}</div>`;
      },
    },
    // A link to a file that is not a page is served by the copy below.
    ignoreDeadLinks: [/\.(?!md$|html$)\w+$/],
    // Copy the docs folder as is next to the HTML: the files that are not pages, and the raw .md pages,
    // so that agents can read `/api/core/round.md` where humans read `/api/core/round.html`.
    buildEnd: ({ outDir }) => cpSync(docs, outDir, { recursive: true }),
    vite: {
      // Vite's public folder: by default `public/` in srcDir, which the docs do not have.
      ...(publicDir && { publicDir }),
      plugins: [
        {
          // Vite empties --out right before writing the client bundle, and VitePress renders the pages
          // after it: the marker is written as soon as the bundle is, not at the end of the build, so that
          // a build that fails or is interrupted later does not leave a folder the next one refuses.
          name: 'ng-online-docs-marker',
          apply: 'build',
          writeBundle: ({ dir }) => {
            if (dir && resolve(dir) === out)
              writeFileSync(
                join(out, SITE_MARKER),
                'Generated by ng-online-docs: wiped on every build.\n',
              );
          },
        },
      ],
    },
    themeConfig: {
      ...(logo && { logo: `/${logo}` }),
      nav: [{ text: 'API reference', link: '/' }],
      sidebar: [
        { text: 'API reference', link: '/' },
        ...entryPointGroups('api'),
        ...(existsSync(join(docs, 'extra-docs'))
          ? [{ text: 'Guides', link: '/extra-docs/', items: guideItems('extra-docs') }]
          : []),
      ],
      search: { provider: 'local' },
      outline: 'deep',
    },
  };
}
