// registry.json is written by hand, so these tests keep it honest (T5.2): every kit file is in
// exactly one item, every import a file makes is covered by that item's dependencies, and the theme
// item matches app/globals.css. The CI job "registry" then installs the items for real.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, posix } from 'node:path';
import { describe, expect, it } from 'vitest';

type RegistryFile = { path: string; type: string; target: string };
type Item = {
  name: string;
  type: string;
  files?: RegistryFile[];
  dependencies?: string[];
  registryDependencies?: string[];
  cssVars?: { theme?: Record<string, string>; light?: Record<string, string>; dark?: Record<string, string> };
};

const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), 'utf8').replace(/\r\n/g, '\n');
const registry = JSON.parse(read('registry.json')) as { name: string; items: Item[] };
const pkg = JSON.parse(read('package.json')) as { dependencies: Record<string, string> };
const items = new Map(registry.items.map((item) => [item.name, item]));

/** Files that make up the kit: everything under core/, ui/ and adapters/ except tests and stories. */
function kitFiles(dir = 'registry/hiwar'): string[] {
  return readdirSync(join(root, dir), { withFileTypes: true }).flatMap((entry) => {
    const path = posix.join(dir, entry.name);
    if (entry.isDirectory()) return kitFiles(path);
    return /\.(ts|tsx)$/.test(entry.name) && !/\.(test|stories)\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

const hiwarName = (reference: string) => reference.match(/^@hiwar\/(.+)$/)?.[1];
const packageName = (entry: string) => entry.replace(/(?<=.)@[^@/]+$/, '');

/**
 * The item and the Hiwar items it lists itself. Not the whole chain: an item has to name what its own
 * files import, so removing a dependency from one item cannot quietly break another.
 */
function direct(name: string): string[] {
  const own = (items.get(name)?.registryDependencies ?? []).flatMap((dependency) => hiwarName(dependency) ?? []);
  return [name, ...own];
}

function importsOf(path: string): string[] {
  const source = read(path);
  return [...source.matchAll(/(?:\bfrom\s+|\bimport\s*\(\s*)['"]([^'"]+)['"]/g)].flatMap((match) => match[1] ?? []);
}

describe('registry.json · shape', () => {
  it('has a unique name per item and a path, type and target per file', () => {
    expect(new Set(registry.items.map((item) => item.name)).size).toBe(registry.items.length);
    for (const item of registry.items) {
      for (const file of item.files ?? []) {
        expect(existsSync(join(root, file.path)), `${item.name}: ${file.path} exists`).toBe(true);
        expect(file.type).toBe('registry:file');
        // The target keeps the folder shape (core/, ui/, adapters/…), so relative imports still resolve.
        expect(file.target).toBe(file.path.replace(/^registry\/hiwar\//, 'components/hiwar/'));
      }
    }
  });

  it('puts every kit file in exactly one item', () => {
    const owners = new Map<string, string[]>();
    for (const item of registry.items) {
      for (const file of item.files ?? []) owners.set(file.path, [...(owners.get(file.path) ?? []), item.name]);
    }
    const all = kitFiles();
    expect(all.length).toBeGreaterThan(30);
    for (const path of all) expect(owners.get(path), `${path} belongs to one item`).toHaveLength(1);
    for (const path of owners.keys()) expect(all, `${path} is a kit file`).toContain(path);
  });

  it('only links to items that exist', () => {
    for (const item of registry.items) {
      for (const dependency of item.registryDependencies ?? []) {
        const name = hiwarName(dependency);
        if (name) expect(items.has(name), `${item.name} → ${dependency}`).toBe(true);
        else expect(dependency, `${item.name}: a shadcn item, written without a namespace`).toMatch(/^[a-z-]+$/);
      }
    }
  });
});

describe('registry.json · every import is covered', () => {
  for (const item of registry.items) {
    for (const file of item.files ?? []) {
      it(`${file.path} (${item.name})`, () => {
        const files = new Set(direct(item.name).flatMap((name) => (items.get(name)?.files ?? []).map((f) => f.path)));
        const packages = new Set((item.dependencies ?? []).map(packageName));
        const shadcn = new Set(item.registryDependencies ?? []);

        for (const specifier of importsOf(file.path)) {
          if (specifier.startsWith('.')) {
            const target = posix.join(posix.dirname(file.path), specifier);
            const found = [target, `${target}.ts`, `${target}.tsx`].some((candidate) => files.has(candidate));
            expect(found, `${specifier} is in ${item.name} or an item it lists`).toBe(true);
          } else if (specifier === '@/lib/utils') {
            // cn() comes with `shadcn init`, which every consumer has run (D12).
          } else if (specifier.startsWith('@/components/ui/')) {
            expect(shadcn, `${specifier} needs a shadcn dependency on ${item.name}`).toContain(specifier.slice('@/components/ui/'.length));
          } else if (specifier.startsWith('@/')) {
            expect.unreachable(`${specifier}: a kit file imports something a consumer does not have`);
          } else if (specifier !== 'react') {
            const name = specifier.startsWith('@') ? specifier.split('/').slice(0, 2).join('/') : specifier.split('/')[0];
            expect(packages, `${name} is listed under ${item.name}'s dependencies`).toContain(name);
          }
        }
      });
    }
  }

  it('pins the packages it lists to the versions this repo tests with', () => {
    for (const item of registry.items) {
      for (const entry of item.dependencies ?? []) {
        const name = packageName(entry);
        const version = entry.slice(name.length + 1);
        if (version) expect(version, `${name} in ${item.name}`).toBe(pkg.dependencies[name]);
      }
    }
  });
});

describe('registry.json · theme', () => {
  const cssVariables = (selector: string) => {
    const css = read('app/globals.css');
    const body = css.match(new RegExp(`\\n${selector} \\{([\\s\\S]*?)\\n\\}`))?.[1] ?? '';
    return Object.fromEntries([...body.matchAll(/^\s*--([\w-]+):\s*([^;]+);/gm)].map((m) => [m[1], m[2]?.trim()]));
  };

  it('carries the same colours as app/globals.css, light and dark', () => {
    const theme = items.get('theme');
    expect(theme?.cssVars?.light).toEqual(cssVariables(':root'));
    expect(theme?.cssVars?.dark).toEqual(cssVariables('\\.dark'));
  });

  it('maps the tokens shadcn does not have onto Tailwind colours', () => {
    const mapped = Object.keys(items.get('theme')?.cssVars?.theme ?? {});
    for (const token of ['destructive-soft', 'warning', 'warning-soft', 'success', 'success-soft', 'code', 'code-foreground']) {
      expect(mapped).toContain(`color-${token}`);
    }
  });
});
