import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

const CLI_PATH = resolve(import.meta.dirname, '../dist/cli.mjs');
const tempDirs: string[] = [];

function makeTempProject(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), 'meterlint-test-'));
  tempDirs.push(dir);
  for (const [rel, content] of Object.entries(files)) {
    const full = join(dir, rel);
    mkdirSync(resolve(full, '..'), { recursive: true });
    writeFileSync(full, content, 'utf8');
  }
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const d = tempDirs.pop()!;
    rmSync(d, { recursive: true, force: true });
  }
});

describe('CLI end-to-end', () => {
  it('prints version and rule list cleanly', () => {
    const version = execFileSync('node', [CLI_PATH, '--version'], { encoding: 'utf8' }).trim();
    expect(version).toMatch(/^\d+\.\d+\.\d+$/);

    const list = execFileSync('node', [CLI_PATH, '--list-rules'], { encoding: 'utf8' });
    expect(list).toContain('ai/missing-max-tokens');
    expect(list).toContain('serverless/wildcard-image-remote-patterns');
  });

  it('exits 1 on a vulnerable Next.js + AI + DB app and emits valid SARIF', () => {
    const dir = makeTempProject({
      'next.config.ts': `export default { images: { remotePatterns: [{ protocol: 'https', hostname: '**' }] } };`,
      'app/api/chat/route.ts': `export async function POST(req: Request) { return Response.json(await generateText({ model, prompt: 'hi' })); }`,
      'vercel.json': `{ "crons": [{ "path": "/api/ping", "schedule": "* * * * *" }] }`,
    });

    let exitCode = 0;
    let stdout = '';
    try {
      stdout = execFileSync('node', [CLI_PATH, dir, '--format', 'sarif'], { encoding: 'utf8' });
    } catch (err: unknown) {
      const e = err as { status?: number; stdout?: string };
      exitCode = e.status ?? 0;
      stdout = e.stdout ?? '';
    }

    expect(exitCode).toBe(1);
    const sarif = JSON.parse(stdout);
    expect(sarif.version).toBe('2.1.0');
    expect(sarif.runs[0].results.length).toBeGreaterThanOrEqual(4);
  });

  it('exits 0 with score 100 on a hardened app', () => {
    const dir = makeTempProject({
      'next.config.ts': `export default { images: { remotePatterns: [{ protocol: 'https', hostname: 'cdn.example.com' }] } };`,
      'middleware.ts': `export function middleware() {} export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'] };`,
      'app/api/chat/route.ts': `
        export const maxDuration = 30;
        export async function POST(req: Request) {
          const session = await getSession(req);
          if (!session) return new Response('Unauthorized', { status: 401 });
          const res = await generateText({
            model,
            prompt: 'hi',
            maxOutputTokens: 300,
            abortSignal: AbortSignal.timeout(15000),
          });
          return Response.json(res);
        }
      `,
    });

    const out = execFileSync('node', [CLI_PATH, dir, '--format', 'json'], { encoding: 'utf8' });
    const parsed = JSON.parse(out);
    expect(parsed.summary.totalFindings).toBe(0);
    expect(parsed.summary.score).toBe(100);
  });
});
