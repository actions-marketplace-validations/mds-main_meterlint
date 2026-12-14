import { scanFiles } from './core/engine.js';
import type { ScanConfig, ScanResult } from './core/types.js';
import { loadConfig } from './node/config.js';
import { getChangedFiles } from './node/git.js';
import { collectFiles } from './node/walker.js';

export * from './core/index.js';
export { loadConfig, STARTER_CONFIG } from './node/config.js';
export { getChangedFiles } from './node/git.js';
export { collectFiles } from './node/walker.js';

export interface ScanDirectoryOptions {
  config?: ScanConfig;
  configPath?: string;
  changedOnly?: boolean;
  baseRef?: string;
}

export async function scanDirectory(
  rootDir: string,
  options?: ScanDirectoryOptions,
): Promise<ScanResult> {
  const fileConfig = await loadConfig(rootDir, options?.configPath);
  const mergedConfig: ScanConfig = {
    ...fileConfig,
    ...options?.config,
    rules: { ...fileConfig.rules, ...options?.config?.rules },
    ignore: [...(fileConfig.ignore ?? []), ...(options?.config?.ignore ?? [])],
  };

  let onlyFiles: Set<string> | undefined;
  if (options?.changedOnly) {
    onlyFiles = getChangedFiles(rootDir, options.baseRef);
  }

  const files = await collectFiles(rootDir, onlyFiles ? { onlyFiles } : undefined);
  return scanFiles(files, mergedConfig);
}
