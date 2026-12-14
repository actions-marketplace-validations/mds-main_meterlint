import { appendFile, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import {
  formatMarkdown,
  formatPretty,
  formatSarif,
  PR_COMMENT_MARKER,
  scanDirectory,
  shouldFail,
  type Severity,
} from './index.js';

function getInput(name: string, fallback = ''): string {
  const key = `INPUT_${name.replace(/[^a-zA-Z0-9_]/g, '_').toUpperCase()}`;
  return (process.env[key] ?? fallback).trim();
}

async function setOutput(name: string, value: string): Promise<void> {
  const outputPath = process.env.GITHUB_OUTPUT;
  if (!outputPath) return;
  await appendFile(outputPath, `${name}=${value}\n`, 'utf8');
}

async function upsertPrComment(token: string, body: string): Promise<void> {
  const eventPath = process.env.GITHUB_EVENT_PATH;
  const repo = process.env.GITHUB_REPOSITORY;
  const apiUrl = process.env.GITHUB_API_URL || 'https://api.github.com';
  if (!eventPath || !repo || !token) return;

  let prNumber: number | undefined;
  try {
    const raw = await readFile(eventPath, 'utf8');
    const event = JSON.parse(raw) as { pull_request?: { number?: number } };
    prNumber = event.pull_request?.number;
  } catch {
    return;
  }
  if (!prNumber) return;

  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json',
    'X-GitHub-Api-Version': '2022-11-28',
  };

  const listUrl = `${apiUrl}/repos/${repo}/issues/${prNumber}/comments?per_page=100`;
  const listRes = await fetch(listUrl, { headers });
  if (!listRes.ok) return;

  const comments = (await listRes.json()) as Array<{ id: number; body?: string }>;
  const existing = comments.find((c) => c.body?.includes(PR_COMMENT_MARKER));

  if (existing) {
    await fetch(`${apiUrl}/repos/${repo}/issues/comments/${existing.id}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ body }),
    });
  } else {
    await fetch(`${apiUrl}/repos/${repo}/issues/${prNumber}/comments`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ body }),
    });
  }
}

async function run(): Promise<void> {
  const targetDir = resolve(getInput('path', '.'));
  const changedOnly = getInput('changed-only', 'false').toLowerCase() === 'true';
  const baseRef = getInput('base-ref', '');
  const failOn = (getInput('fail-on', 'high') || 'high') as Severity | 'none';
  const sarifFile = getInput('sarif-file', '');
  const postComment = getInput('comment', 'false').toLowerCase() === 'true';
  const token = getInput('github-token', process.env.GITHUB_TOKEN ?? '');
  const configPath = getInput('config', '');

  const result = await scanDirectory(targetDir, {
    ...(configPath ? { configPath } : {}),
    changedOnly,
    ...(baseRef ? { baseRef } : {}),
  });

  process.stdout.write(formatPretty(result, { color: false }));

  const markdown = formatMarkdown(result);
  if (process.env.GITHUB_STEP_SUMMARY) {
    await appendFile(process.env.GITHUB_STEP_SUMMARY, `${markdown}\n`, 'utf8');
  }

  if (sarifFile) {
    const absSarif = resolve(sarifFile);
    await writeFile(absSarif, formatSarif(result), 'utf8');
    await setOutput('sarif-file', absSarif);
  }

  await setOutput('score', String(result.summary.score));
  await setOutput('findings-count', String(result.summary.totalFindings));
  await setOutput('critical-count', String(result.summary.bySeverity.critical));
  await setOutput('high-count', String(result.summary.bySeverity.high));

  if (postComment && token) {
    await upsertPrComment(token, markdown);
  }

  if (shouldFail(result, failOn)) {
    console.error(
      `meterlint failed: found ${result.summary.totalFindings} finding(s) at or above severity "${failOn}".`,
    );
    process.exit(1);
  }
}

run().catch((err) => {
  console.error(`meterlint action error: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
