import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { checkExternal, checkLocalLinks, extractLinks, headingAnchors } from './check-links';

describe('extractLinks', () => {
  it('finds inline links, images, reference definitions, autolinks and bare addresses, with their lines', () => {
    const links = extractLinks(
      ['[a](docs/A.md) and ![shot](docs/images/x.png "title")', '', '[ref]: ./B.md', 'see <https://example.org/x>', 'or https://example.com/page.'].join('\n'),
    );
    expect(links).toEqual([
      { target: 'docs/A.md', line: 1 },
      { target: 'docs/images/x.png', line: 1 },
      { target: './B.md', line: 3 },
      { target: 'https://example.org/x', line: 4 },
      { target: 'https://example.com/page', line: 5 },
    ]);
  });

  it('counts a link once when it is both a markdown link and an address', () => {
    expect(extractLinks('[site](https://example.com/a)')).toEqual([{ target: 'https://example.com/a', line: 1 }]);
  });

  it('ignores code: fenced blocks and inline code', () => {
    const md = ['```bash', 'curl https://example.com/in-fence', '[x](nope.md)', '```', 'use `[y](nope.md)` or `https://example.com/inline` here', '[real](real.md)'].join('\n');
    expect(extractLinks(md)).toEqual([{ target: 'real.md', line: 6 }]);
  });

  it('skips a placeholder address with no host', () => {
    expect(extractLinks('npx shadcn add https://<demo-domain>/r/x.json')).toEqual([]);
  });
});

describe('headingAnchors', () => {
  it("follows GitHub's slugs: lowercase, punctuation dropped, spaces to hyphens", () => {
    const anchors = headingAnchors('# Hiwar · حوار\n## Requirements\n### What `pnpm dev` does (T1.7)\n## CI (`.github/workflows/ci.yml`)');
    expect(anchors).toContain('hiwar--حوار');
    expect(anchors).toContain('requirements');
    expect(anchors).toContain('what-pnpm-dev-does-t17');
    expect(anchors).toContain('ci-githubworkflowsciyml');
  });

  it('numbers repeated headings and ignores # lines inside code', () => {
    const anchors = headingAnchors('## Tests\n## Tests\n```\n# not a heading\n```');
    expect([...anchors].sort()).toEqual(['tests', 'tests-1']);
  });

  it("uses a link's text, not its address", () => {
    expect(headingAnchors('## See [the docs](docs/X.md)')).toContain('see-the-docs');
  });
});

describe('checkLocalLinks', () => {
  let root: string;
  beforeAll(() => {
    root = mkdtempSync(join(tmpdir(), 'hiwar-links-'));
    mkdirSync(join(root, 'docs'));
    writeFileSync(join(root, 'docs', 'A.md'), '# Alpha\n## Beta section\n[up](../README.md#top) [self](#alpha) [bad](#nowhere)\n');
    writeFileSync(
      join(root, 'README.md'),
      [
        '# Top',
        '[ok](docs/A.md) [ok anchor](docs/A.md#beta-section) [missing file](docs/Z.md) [missing anchor](docs/A.md#gamma)',
        '[outside](../secret.md) [mail](mailto:a@b.c) [web](https://example.com/x) [local](http://localhost:3000)',
        '[encoded](docs/A.md#beta-section)',
      ].join('\n'),
    );
  });
  afterAll(() => rmSync(root, { recursive: true, force: true }));

  it('reports a missing file, a missing anchor, and a path out of the repo; passes the good ones', () => {
    const { problems, external } = checkLocalLinks('README.md', root);
    expect(problems.map((p) => [p.target, p.line])).toEqual([
      ['docs/Z.md', 2],
      ['docs/A.md#gamma', 2],
      ['../secret.md', 3],
    ]);
    expect(external.map((l) => l.target)).toEqual(['https://example.com/x']);
  });

  it('resolves links relative to the file, and #anchor to the same file', () => {
    const { problems } = checkLocalLinks('docs/A.md', root);
    expect(problems.map((p) => p.target)).toEqual(['#nowhere']);
  });
});

describe('checkExternal', () => {
  const answer = (...statuses: (number | Error)[]) => {
    let call = 0;
    return (async () => {
      const next = statuses[Math.min(call++, statuses.length - 1)]!;
      if (next instanceof Error) throw next;
      return { status: next, ok: next >= 200 && next < 300 } as Response;
    }) as typeof fetch;
  };

  it('is ok on a good answer', async () => expect(await checkExternal('https://x.test', answer(200))).toBe('ok'));
  it('is broken when HEAD and GET both say 404', async () => expect(await checkExternal('https://x.test', answer(404, 404))).toBe('broken'));
  it('is broken on 410', async () => expect(await checkExternal('https://x.test', answer(410, 410))).toBe('broken'));
  it('asks again with GET when HEAD says 404 (some servers answer HEAD wrongly)', async () => expect(await checkExternal('https://x.test', answer(404, 200))).toBe('ok'));
  it('is unknown on a rate limit, a server error or a network failure, never broken', async () => {
    expect(await checkExternal('https://x.test', answer(429, 429))).toBe('unknown');
    expect(await checkExternal('https://x.test', answer(500, 500))).toBe('unknown');
    expect(await checkExternal('https://x.test', answer(new Error('offline')))).toBe('unknown');
  });
});
