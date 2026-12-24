import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import type { Plugin } from 'vite';

/**
 * Writes third-party-notices.txt into the build: the name, version, licence
 * and licence text of every open-source package whose code ends up in the
 * bundle. Open-source licences ask for exactly this, and collecting it from
 * the bundle itself means the list cannot fall out of date.
 */

export const NOTICES_FILE = 'third-party-notices.txt';

/**
 * Packages inside the generated service worker. It is bundled by Workbox,
 * outside Vite, so its modules are not seen by this plugin. Each entry is the
 * chain of packages to resolve through, starting from the project root.
 */
const SERVICE_WORKER_PACKAGES: readonly (readonly string[])[] = [
  ['workbox-build', 'workbox-core'],
  ['workbox-build', 'workbox-precaching'],
  ['workbox-build', 'workbox-routing'],
  ['workbox-build', 'workbox-strategies'],
  ['workbox-build', 'workbox-expiration'],
  ['workbox-build', 'workbox-expiration', 'idb'],
  ['workbox-build', 'workbox-cacheable-response'],
  ['workbox-build', 'workbox-range-requests'],
];

/**
 * Libraries that another package carries a copy of. Such a copy has no package
 * of its own, so the bundle names only its carrier, and the notice of the
 * library itself would be missing. `module` is the end of the path of the
 * copied file; `packageName` is a dependency of this project that is the same
 * library and ships its licence text.
 *
 * three.js carries the decoder of meshoptimizer, which unpacks the model files.
 */
const EMBEDDED_COPIES: readonly { readonly module: string; readonly packageName: string }[] = [
  { module: '/three/examples/jsm/libs/meshopt_decoder.module.js', packageName: 'meshoptimizer' },
];

/** The library a bundled module is a copy of, if it is one of the known copies. */
export function embeddedPackageOf(moduleId: string): string | undefined {
  const path = (moduleId.replace(/^\0+/, '').split('?')[0] ?? '').replaceAll('\\', '/');
  return EMBEDDED_COPIES.find((copy) => path.endsWith(copy.module))?.packageName;
}

export interface PackageNotice {
  readonly name: string;
  readonly version: string;
  readonly licence: string;
  readonly text: string | undefined;
}

/** Directory of the package that `moduleId` belongs to; undefined for the app's own code. */
export function packageDirOf(moduleId: string): string | undefined {
  const path = (moduleId.replace(/^\0+/, '').split('?')[0] ?? '').replaceAll('\\', '/');
  const marker = '/node_modules/';
  const at = path.lastIndexOf(marker);
  if (at === -1) return undefined;
  const [first, second] = path.slice(at + marker.length).split('/');
  if (!first || first.startsWith('.')) return undefined;
  const name = first.startsWith('@') ? (second ? `${first}/${second}` : undefined) : first;
  return name === undefined ? undefined : path.slice(0, at + marker.length) + name;
}

export function readNotice(packageDir: string): PackageNotice | undefined {
  const manifestPath = join(packageDir, 'package.json');
  if (!existsSync(manifestPath)) return undefined;
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as {
    name?: string;
    version?: string;
    license?: string;
  };
  if (!manifest.name) return undefined;
  const licenceFile = readdirSync(packageDir).find((file) =>
    /^(?:licen[cs]e|copying)(?:[.-]|$)/i.test(file),
  );
  return {
    name: manifest.name,
    version: manifest.version ?? '',
    licence: manifest.license ?? 'see the licence text',
    text: licenceFile ? readFileSync(join(packageDir, licenceFile), 'utf8').trim() : undefined,
  };
}

function resolveChain(root: string, chain: readonly string[]): string | undefined {
  let from = join(root, 'package.json');
  for (const name of chain) {
    try {
      from = createRequire(from).resolve(`${name}/package.json`);
    } catch {
      return undefined;
    }
  }
  return dirname(from);
}

export function formatNotices(appName: string, notices: readonly PackageNotice[]): string {
  const sorted = [...notices].sort((a, b) => a.name.localeCompare(b.name));
  const lines = [
    `${appName} includes the open-source software listed below.`,
    `Each package is used under the licence that follows its name.`,
    '',
    ...sorted.map((notice) => `  ${notice.name} ${notice.version} - ${notice.licence}`),
    '',
  ];
  for (const notice of sorted) {
    lines.push(
      '='.repeat(78),
      `${notice.name} ${notice.version}`,
      `Licence: ${notice.licence}`,
      '',
    );
    lines.push(notice.text ?? '(The package does not ship a separate licence file.)', '');
  }
  return `${lines.join('\n')}\n`;
}

export function thirdPartyNotices(appName: string): Plugin {
  let root = process.cwd();
  return {
    name: 'third-party-notices',
    configResolved(config) {
      root = config.root;
    },
    // In development nothing is bundled, so there is no list to show yet.
    configureServer(server) {
      server.middlewares.use(`/${NOTICES_FILE}`, (_request, response) => {
        response.setHeader('Content-Type', 'text/plain; charset=utf-8');
        response.end('This list is generated by "pnpm build".\n');
      });
    },
    generateBundle(_options, bundle) {
      const dirs = new Set<string>();
      for (const output of Object.values(bundle)) {
        if (output.type !== 'chunk') continue;
        for (const id of output.moduleIds) {
          const dir = packageDirOf(id);
          if (dir) dirs.add(dir);
          const embedded = embeddedPackageOf(id);
          if (embedded === undefined) continue;
          // Read from the project's own copy of the library: its package does
          // not let `package.json` be resolved, so the path is built by hand.
          const embeddedDir = join(root, 'node_modules', embedded).replaceAll('\\', '/');
          if (existsSync(join(embeddedDir, 'package.json'))) dirs.add(embeddedDir);
          else this.warn(`Licence notice: package "${embedded}" was not found.`);
        }
      }
      for (const chain of SERVICE_WORKER_PACKAGES) {
        const dir = resolveChain(root, chain);
        if (dir) dirs.add(dir.replaceAll('\\', '/'));
        else this.warn(`Licence notice: package "${chain.at(-1) ?? ''}" was not found.`);
      }
      const byName = new Map<string, PackageNotice>();
      for (const dir of dirs) {
        const notice = readNotice(dir);
        if (notice) byName.set(`${notice.name}@${notice.version}`, notice);
      }
      this.emitFile({
        type: 'asset',
        fileName: NOTICES_FILE,
        source: formatNotices(appName, [...byName.values()]),
      });
    },
  };
}
