import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import type { ScanConfig, Severity } from '../core/types.js';

const VALID_SEVERITIES = new Set<string>(['critical', 'high', 'medium', 'low']);

export async function loadConfig(rootDir: string, explicitPath?: string): Promise<ScanConfig> {
  const target = explicitPath ? resolve(explicitPath) : join(resolve(rootDir), '.meterlint.json');

  let raw: string;
  try {
    raw = await readFile(target, 'utf8');
  } catch {
    if (explicitPath) {
      throw new Error(`Config file not found: ${target}`);
    }
    return {};
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    throw new Error(
      `Invalid JSON in ${target}: ${err instanceof Error ? err.message : String(err)}`,
    );
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`Config file ${target} must export a JSON object.`);
  }

  const obj = parsed as Record<string, unknown>;
  const config: ScanConfig = {};

  if (obj.rules && typeof obj.rules === 'object' && !Array.isArray(obj.rules)) {
    const rules: Record<string, Severity | 'off'> = {};
    for (const [key, val] of Object.entries(obj.rules as Record<string, unknown>)) {
      if (val === 'off' || (typeof val === 'string' && VALID_SEVERITIES.has(val))) {
        rules[key] = val as Severity | 'off';
      }
    }
    config.rules = rules;
  }

  if (Array.isArray(obj.ignore)) {
    config.ignore = obj.ignore.filter((v): v is string => typeof v === 'string');
  }

  if (typeof obj.publicAssetMaxMB === 'number' && obj.publicAssetMaxMB > 0) {
    config.publicAssetMaxMB = obj.publicAssetMaxMB;
  }

  if (
    obj.failOn === 'none' ||
    (typeof obj.failOn === 'string' && VALID_SEVERITIES.has(obj.failOn))
  ) {
    config.failOn = obj.failOn as Severity | 'none';
  }

  return config;
}

export const STARTER_CONFIG = JSON.stringify(
  {
    failOn: 'high',
    publicAssetMaxMB: 2,
    ignore: ['tests', 'fixtures'],
    rules: {
      'serverless/force-dynamic-public-page': 'medium',
    },
  },
  null,
  2,
);
