export type Severity = 'critical' | 'high' | 'medium' | 'low';

export type RuleCategory = 'ai' | 'serverless' | 'db' | 'api';

export const SEVERITY_ORDER: Record<Severity, number> = {
  critical: 4,
  high: 3,
  medium: 2,
  low: 1,
};

export const SEVERITY_PENALTY: Record<Severity, number> = {
  critical: 25,
  high: 12,
  medium: 5,
  low: 2,
};

export interface FileInput {
  /** Normalized POSIX-style relative path, e.g. "app/api/chat/route.ts" */
  path: string;
  /** UTF-8 source text; may be empty for binary files checked only by sizeBytes */
  content: string;
  /** Optional byte size on disk (used for public/ media egress checks without reading binaries) */
  sizeBytes?: number;
}

export interface Finding {
  ruleId: string;
  title: string;
  category: RuleCategory;
  severity: Severity;
  file: string;
  line: number;
  column: number;
  message: string;
  costImpact: string;
  fix: string;
  snippet?: string;
}

export interface IgnoreDirective {
  line: number;
  fileLevel: boolean;
  /** Empty array means ignore all rules on this target */
  rules: string[];
}

export interface CallSite {
  callee: string;
  shortName: string;
  isNew: boolean;
  line: number;
  column: number;
  argText: string;
  objectKeys: Set<string>;
  objectValues: Map<string, string>;
  chainedMethods: string[];
  inLoop: boolean;
  inHandler: boolean;
  enclosingFunction: string | null;
  snippet: string;
}

export interface ExportInfo {
  name: string;
  kind: 'const' | 'function' | 'default' | 'other';
  value?: string;
  line: number;
  column: number;
  bodyText?: string;
}

export interface TaggedTemplate {
  tag: string;
  content: string;
  line: number;
  column: number;
}

export interface ParsedScript {
  filePath: string;
  lines: string[];
  /** Code with comments and string contents neutralized for fast safe checks */
  codeWithoutComments: string;
  directives: Set<string>;
  imports: Set<string>;
  exports: ExportInfo[];
  calls: CallSite[];
  taggedTemplates: TaggedTemplate[];
  ignores: IgnoreDirective[];
}

export interface RuleContext {
  file: FileInput;
  config: ResolvedScanConfig;
  getScript: () => ParsedScript;
  report: (issue: {
    line: number;
    column?: number;
    message: string;
    fix?: string;
    snippet?: string;
  }) => void;
}

export interface Rule {
  id: string;
  title: string;
  category: RuleCategory;
  defaultSeverity: Severity;
  description: string;
  costImpact: string;
  defaultFix: string;
  /** Optional quick filename filter; if omitted, rule runs on all files */
  matchFile?: (filePath: string) => boolean;
  check: (ctx: RuleContext) => void;
}

export interface ScanConfig {
  /** Override severity per ruleId or disable with "off" */
  rules?: Record<string, Severity | 'off'>;
  /** Glob-like path prefixes or substrings to ignore */
  ignore?: string[];
  /** Max allowed media file size inside public/ in megabytes (default: 2) */
  publicAssetMaxMB?: number;
  /** Minimum severity that causes non-zero CLI exit (default: "high") */
  failOn?: Severity | 'none';
}

export interface ResolvedScanConfig {
  rules: Record<string, Severity | 'off'>;
  ignore: string[];
  publicAssetMaxMB: number;
  failOn: Severity | 'none';
}

export interface ScanSummary {
  filesScanned: number;
  totalFindings: number;
  score: number;
  bySeverity: Record<Severity, number>;
  byCategory: Record<RuleCategory, number>;
}

export interface ScanResult {
  version: string;
  findings: Finding[];
  summary: ScanSummary;
  durationMs: number;
}
