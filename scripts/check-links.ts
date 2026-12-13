// T5.3: the link check. Every link in README.md and docs/*.md must lead somewhere:
//   - a link to a file in the repo must name a file that exists;
//   - a #anchor must match a heading in the file it points at (GitHub's slug rules);
//   - an http(s) link must not answer 404 or 410. Other answers (rate limits, timeouts, a site that
//     refuses robots) are reported as warnings, because they say nothing about the link.
//
//   pnpm links            (CI job "links" runs this)
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

export interface Link {
  target: string;
  line: number;
}

/** The links of a markdown file: inline links and images, reference definitions and <autolinks>; none from code. */
export function extractLinks(markdown: string): Link[] {
  const links: Link[] = [];
  let fence: string | null = null;
  markdown.split(/\r?\n/).forEach((raw, index) => {
    const fenceMatch = raw.match(/^\s{0,3}(`{3,}|~{3,})/);
    if (fenceMatch) {
      if (fence === null) fence = fenceMatch[1]![0]!;
      else if (fenceMatch[1]![0] === fence) fence = null;
      return;
    }
    if (fence !== null) return;

    const line = raw.replace(/`+[^`]*`+/g, ''); // inline code is not a link
    for (const m of line.matchAll(/!?\[[^\]]*\]\(\s*<?([^)\s>]+)>?(?:\s+["'][^)]*["'])?\s*\)/g)) links.push({ target: m[1]!, line: index + 1 });
    for (const m of line.matchAll(/^\s{0,3}\[[^\]]+\]:\s*<?(\S+?)>?(?:\s|$)/g)) links.push({ target: m[1]!, line: index + 1 });
    for (const m of line.matchAll(/<(https?:\/\/[^>\s]+)>/g)) links.push({ target: m[1]!, line: index + 1 });
    // A bare address is a link on GitHub too. Placeholders such as https://<demo-domain> have no host and are skipped.
    for (const m of line.matchAll(/https?:\/\/[^\s<>()\]\['"`]+/g)) {
      const target = m[0].replace(/[.,;:!?*_]+$/, '');
      if (!links.some((l) => l.target === target && l.line === index + 1)) links.push({ target, line: index + 1 });
    }
  });
  return links;
}

/** The anchors GitHub makes for the headings of a markdown file (lowercase, punctuation dropped, spaces to hyphens, -1 for repeats). */
export function headingAnchors(markdown: string): Set<string> {
  const anchors = new Set<string>();
  const seen = new Map<string, number>();
  let fence: string | null = null;
  for (const raw of markdown.split(/\r?\n/)) {
    const fenceMatch = raw.match(/^\s{0,3}(`{3,}|~{3,})/);
    if (fenceMatch) {
      if (fence === null) fence = fenceMatch[1]![0]!;
      else if (fenceMatch[1]![0] === fence) fence = null;
      continue;
    }
    if (fence !== null) continue;
    const heading = raw.match(/^#{1,6}\s+(.+?)\s*#*\s*$/);
    if (!heading) continue;
    const text = heading[1]!
      .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1') // a link's text, not its address
      .replace(/[`*_~]/g, '')
      .toLowerCase();
    const slug = text.replace(/[^\p{L}\p{N}\p{M}\s_-]/gu, '').trim().replace(/\s/g, '-');
    const count = seen.get(slug) ?? 0;
    seen.set(slug, count + 1);
    anchors.add(count === 0 ? slug : `${slug}-${count}`);
  }
  return anchors;
}

export interface Problem {
  file: string;
  line: number;
  target: string;
  reason: string;
}

/** The problems with a file's links to other files and anchors (not the web). Pure but for reading files. */
export function checkLocalLinks(file: string, root: string, read = (path: string) => readFileSync(path, 'utf8')): { problems: Problem[]; external: (Link & { file: string })[] } {
  const problems: Problem[] = [];
  const external: (Link & { file: string })[] = [];
  const text = read(join(root, file));

  for (const link of extractLinks(text)) {
    const { target, line } = link;
    if (/^https?:\/\//i.test(target)) {
      if (/^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/i.test(target)) continue; // the commands in the README, not links to check
      external.push({ ...link, file });
      continue;
    }
    if (/^[a-z][a-z0-9+.-]*:/i.test(target)) continue; // mailto:, tel: …

    const [path = '', anchor] = decodeURI(target).split('#') as [string, string | undefined];
    const targetFile = path === '' ? file : relative(root, resolve(root, dirname(file), path)).replaceAll('\\', '/');
    const absolute = join(root, targetFile);
    if (targetFile.startsWith('..') || !existsSync(absolute)) {
      problems.push({ file, line, target, reason: `${targetFile} does not exist` });
      continue;
    }
    if (anchor && absolute.endsWith('.md') && statSync(absolute).isFile()) {
      const anchors = headingAnchors(targetFile === file ? text : read(absolute));
      if (!anchors.has(anchor.toLowerCase())) problems.push({ file, line, target, reason: `no heading "#${anchor}" in ${targetFile}` });
    }
  }
  return { problems, external };
}

/** 'broken' for 404 and 410, 'ok' for a good answer, 'unknown' for anything that says nothing about the link. */
export async function checkExternal(url: string, fetcher: typeof fetch = fetch): Promise<'ok' | 'broken' | 'unknown'> {
  for (const method of ['HEAD', 'GET'] as const) {
    try {
      const response = await fetcher(url, { method, redirect: 'follow', signal: AbortSignal.timeout(15_000), headers: { 'user-agent': 'hiwar-link-check' } });
      if (response.status === 404 || response.status === 410) {
        if (method === 'GET') return 'broken';
        continue; // some servers answer HEAD wrongly: ask again with GET
      }
      if (response.ok) return 'ok';
      if (method === 'GET') return 'unknown';
    } catch {
      if (method === 'GET') return 'unknown';
    }
  }
  return 'unknown';
}

function markdownFiles(root: string): string[] {
  const docs = readdirSync(join(root, 'docs'), { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.md'))
    .map((entry) => `docs/${entry.name}`);
  return ['README.md', ...docs];
}

async function main() {
  const root = process.cwd();
  const problems: Problem[] = [];
  const external = new Map<string, (Link & { file: string })[]>();
  for (const file of markdownFiles(root)) {
    const result = checkLocalLinks(file, root);
    problems.push(...result.problems);
    for (const link of result.external) external.set(link.target, [...(external.get(link.target) ?? []), link]);
  }

  const targets = [...external.keys()];
  const results = new Map<string, Awaited<ReturnType<typeof checkExternal>>>();
  // A few at a time: kind to the sites, quick enough for CI.
  for (let i = 0; i < targets.length; i += 6) {
    await Promise.all(targets.slice(i, i + 6).map(async (url) => results.set(url, await checkExternal(url))));
  }
  for (const [url, result] of results) {
    const where = external.get(url)![0]!;
    if (result === 'broken') problems.push({ file: where.file, line: where.line, target: url, reason: 'the page answers 404 or 410' });
    if (result === 'unknown') console.warn(`⚠ ${where.file}:${where.line} ${url}: no clear answer (not counted as broken)`);
  }

  for (const p of problems) console.error(`✖ ${p.file}:${p.line} ${p.target}: ${p.reason}`);
  const links = markdownFiles(root).length;
  console.log(`${problems.length === 0 ? '✔' : '✖'} ${links} files, ${targets.length} web links, ${problems.length} broken`);
  process.exit(problems.length === 0 ? 0 : 1);
}

if (import.meta.main) await main();
