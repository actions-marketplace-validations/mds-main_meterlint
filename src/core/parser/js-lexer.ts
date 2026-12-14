import type {
  CallSite,
  ExportInfo,
  IgnoreDirective,
  ParsedScript,
  TaggedTemplate,
} from '../types.js';

type TokenKind =
  | 'ident'
  | 'string'
  | 'template'
  | 'number'
  | 'regex'
  | 'punct';

interface Token {
  kind: TokenKind;
  value: string;
  raw: string;
  line: number;
  column: number;
  start: number;
  end: number;
}

const REGEX_PRECEDING_KEYWORDS = new Set([
  'return',
  'case',
  'throw',
  'in',
  'of',
  'typeof',
  'void',
  'delete',
  'new',
  'await',
  'yield',
  'else',
]);

const REGEX_PRECEDING_PUNCT = new Set([
  '(',
  '[',
  '{',
  ',',
  ';',
  ':',
  '=',
  '!',
  '?',
  '&',
  '|',
  '^',
  '~',
  '+',
  '-',
  '*',
  '%',
  '<',
  '>',
  '=>',
  '&&',
  '||',
  '??',
]);

const LOOP_ITERATOR_METHODS = new Set([
  'map',
  'forEach',
  'flatMap',
  'reduce',
  'filter',
  'some',
  'every',
]);

const HTTP_HANDLER_NAMES = new Set([
  'GET',
  'POST',
  'PUT',
  'PATCH',
  'DELETE',
  'HEAD',
  'OPTIONS',
]);

function isIdentStart(ch: number): boolean {
  return (
    (ch >= 65 && ch <= 90) || // A-Z
    (ch >= 97 && ch <= 122) || // a-z
    ch === 95 || // _
    ch === 36 // $
  );
}

function isIdentPart(ch: number): boolean {
  return isIdentStart(ch) || (ch >= 48 && ch <= 57);
}

function parseIgnoreComment(text: string, line: number): IgnoreDirective | null {
  const fileMatch = /meterlint-ignore-file(?:\s+([a-z0-9/_,\s-]+))?/i.exec(text);
  if (fileMatch) {
    const rawRules = fileMatch[1]?.split(':')[0]?.trim() ?? '';
    const rules = rawRules
      ? rawRules
          .split(/[\s,]+/)
          .map((r) => r.trim())
          .filter((r) => r.includes('/'))
      : [];
    return { line, fileLevel: true, rules };
  }

  const lineMatch = /meterlint-ignore(?:-next-line)?(?:\s+([^\n*]+))?/i.exec(text);
  if (lineMatch) {
    const rawRules = lineMatch[1]?.split(':')[0]?.trim() ?? '';
    const rules = rawRules
      ? rawRules
          .split(/[\s,]+/)
          .map((r) => r.trim())
          .filter((r) => r.includes('/'))
      : [];
    return { line, fileLevel: false, rules };
  }

  return null;
}

/**
 * Single-pass linear-time O(n) JS/TS/JSX/TSX lexer.
 * Immune to ReDoS and handles comments, strings, template literals, and regexes.
 */
function tokenize(source: string): {
  tokens: Token[];
  ignores: IgnoreDirective[];
  codeWithoutComments: string;
} {
  const tokens: Token[] = [];
  const ignores: IgnoreDirective[] = [];
  const strippedChars: string[] = [];

  const len = source.length;
  let i = 0;
  let line = 1;
  let col = 1;

  const advance = (count = 1): void => {
    for (let k = 0; k < count; k++) {
      if (source.charCodeAt(i) === 10) {
        line++;
        col = 1;
      } else {
        col++;
      }
      i++;
    }
  };

  while (i < len) {
    const ch = source.charCodeAt(i);
    const next = i + 1 < len ? source.charCodeAt(i + 1) : 0;

    // Whitespace
    if (ch === 32 || ch === 9 || ch === 13 || ch === 10) {
      strippedChars.push(source[i]!);
      advance();
      continue;
    }

    // Line comment //
    if (ch === 47 && next === 47) {
      const commentLine = line;
      const start = i;
      advance(2);
      while (i < len && source.charCodeAt(i) !== 10) {
        advance();
      }
      const commentText = source.slice(start, i);
      const directive = parseIgnoreComment(commentText, commentLine);
      if (directive) ignores.push(directive);
      strippedChars.push(' ');
      continue;
    }

    // Block comment /* ... */
    if (ch === 47 && next === 42) {
      const commentLine = line;
      const start = i;
      advance(2);
      while (i < len) {
        if (source.charCodeAt(i) === 42 && source.charCodeAt(i + 1) === 47) {
          advance(2);
          break;
        }
        if (source.charCodeAt(i) === 10) strippedChars.push('\n');
        advance();
      }
      const commentText = source.slice(start, i);
      const directive = parseIgnoreComment(commentText, commentLine);
      if (directive) ignores.push(directive);
      strippedChars.push(' ');
      continue;
    }

    // Single or double quoted string
    if (ch === 34 || ch === 39) {
      const quote = ch;
      const start = i;
      const startLine = line;
      const startCol = col;
      advance();
      while (i < len) {
        const c = source.charCodeAt(i);
        if (c === 92) {
          advance(i + 1 < len ? 2 : 1);
          continue;
        }
        if (c === quote) {
          advance();
          break;
        }
        if (c === 10) {
          break;
        }
        advance();
      }
      const raw = source.slice(start, i);
      const value = raw.length >= 2 ? raw.slice(1, -1) : '';
      tokens.push({ kind: 'string', value, raw, line: startLine, column: startCol, start, end: i });
      strippedChars.push(raw);
      continue;
    }

    // Template literal `...` (handles nested ${...} cleanly in linear time)
    if (ch === 96) {
      const start = i;
      const startLine = line;
      const startCol = col;
      advance();
      let braceDepth = 0;
      while (i < len) {
        const c = source.charCodeAt(i);
        if (c === 92) {
          advance(i + 1 < len ? 2 : 1);
          continue;
        }
        if (c === 36 && source.charCodeAt(i + 1) === 123) {
          braceDepth++;
          advance(2);
          continue;
        }
        if (braceDepth > 0 && c === 123) {
          braceDepth++;
          advance();
          continue;
        }
        if (braceDepth > 0 && c === 125) {
          braceDepth--;
          advance();
          continue;
        }
        if (braceDepth === 0 && c === 96) {
          advance();
          break;
        }
        advance();
      }
      const raw = source.slice(start, i);
      const value = raw.length >= 2 ? raw.slice(1, -1) : '';
      tokens.push({ kind: 'template', value, raw, line: startLine, column: startCol, start, end: i });
      strippedChars.push(raw);
      continue;
    }

    // Regex literal check
    if (ch === 47) {
      const prev = tokens[tokens.length - 1];
      const canBeRegex =
        !prev ||
        (prev.kind === 'punct' && REGEX_PRECEDING_PUNCT.has(prev.value)) ||
        (prev.kind === 'ident' && REGEX_PRECEDING_KEYWORDS.has(prev.value));

      if (canBeRegex) {
        const start = i;
        const startLine = line;
        const startCol = col;
        advance();
        let inClass = false;
        let closed = false;
        while (i < len) {
          const c = source.charCodeAt(i);
          if (c === 92) {
            advance(i + 1 < len ? 2 : 1);
            continue;
          }
          if (c === 91) inClass = true;
          else if (c === 93) inClass = false;
          else if (c === 47 && !inClass) {
            advance();
            closed = true;
            while (i < len && isIdentStart(source.charCodeAt(i))) advance();
            break;
          } else if (c === 10) {
            break;
          }
          advance();
        }
        if (closed) {
          const raw = source.slice(start, i);
          tokens.push({ kind: 'regex', value: raw, raw, line: startLine, column: startCol, start, end: i });
          strippedChars.push(raw);
          continue;
        }
        // Fallback: rewind if not a valid regex literal
        i = start;
        line = startLine;
        col = startCol;
      }
    }

    // Numbers
    if (ch >= 48 && ch <= 57) {
      const start = i;
      const startLine = line;
      const startCol = col;
      while (
        i < len &&
        ((source.charCodeAt(i) >= 48 && source.charCodeAt(i) <= 57) ||
          source.charCodeAt(i) === 46 ||
          source.charCodeAt(i) === 95 ||
          source.charCodeAt(i) === 120 ||
          source.charCodeAt(i) === 88 ||
          (source.charCodeAt(i) >= 97 && source.charCodeAt(i) <= 102) ||
          (source.charCodeAt(i) >= 65 && source.charCodeAt(i) <= 70))
      ) {
        advance();
      }
      const raw = source.slice(start, i);
      tokens.push({ kind: 'number', value: raw, raw, line: startLine, column: startCol, start, end: i });
      strippedChars.push(raw);
      continue;
    }

    // Identifiers
    if (isIdentStart(ch)) {
      const start = i;
      const startLine = line;
      const startCol = col;
      while (i < len && isIdentPart(source.charCodeAt(i))) {
        advance();
      }
      const raw = source.slice(start, i);
      tokens.push({ kind: 'ident', value: raw, raw, line: startLine, column: startCol, start, end: i });
      strippedChars.push(raw);
      continue;
    }

    // Multi-char punctuation
    const start = i;
    const startLine = line;
    const startCol = col;
    const two = source.slice(i, i + 2);
    if (two === '=>' || two === '&&' || two === '||' || two === '??' || two === '?.') {
      advance(2);
      tokens.push({ kind: 'punct', value: two, raw: two, line: startLine, column: startCol, start, end: i });
      strippedChars.push(two);
      continue;
    }

    const one = source[i]!;
    advance();
    tokens.push({ kind: 'punct', value: one, raw: one, line: startLine, column: startCol, start, end: i });
    strippedChars.push(one);
  }

  return {
    tokens,
    ignores,
    codeWithoutComments: strippedChars.join(''),
  };
}

function findMatchingClose(tokens: Token[], openIndex: number, openVal: string, closeVal: string): number {
  let depth = 0;
  for (let i = openIndex; i < tokens.length; i++) {
    const t = tokens[i]!;
    if (t.kind === 'punct' && t.value === openVal) depth++;
    else if (t.kind === 'punct' && t.value === closeVal) {
      depth--;
      if (depth === 0) return i;
    }
  }
  return tokens.length - 1;
}

function extractObjectKeysAndValues(
  tokens: Token[],
  startIdx: number,
  endIdx: number,
): { keys: Set<string>; values: Map<string, string> } {
  const keys = new Set<string>();
  const values = new Map<string, string>();

  let braceDepth = 0;
  for (let i = startIdx; i <= endIdx && i < tokens.length; i++) {
    const t = tokens[i]!;
    if (t.kind === 'punct' && t.value === '{') {
      braceDepth++;
      continue;
    }
    if (t.kind === 'punct' && t.value === '}') {
      braceDepth = Math.max(0, braceDepth - 1);
      continue;
    }
    if (braceDepth >= 1 && (t.kind === 'ident' || t.kind === 'string')) {
      const next = tokens[i + 1];
      // Standard property `key: value`
      if (next?.kind === 'punct' && next.value === ':') {
        keys.add(t.value);
        const valTok = tokens[i + 2];
        if (valTok && (valTok.kind === 'string' || valTok.kind === 'number' || valTok.kind === 'ident')) {
          if (!values.has(t.value)) {
            values.set(t.value, valTok.value);
          }
        }
      } else if (
        t.kind === 'ident' &&
        (next?.kind === 'punct' && (next.value === ',' || next.value === '}'))
      ) {
        // Shorthand property `{ maxTokens, abortSignal }`
        const prev = tokens[i - 1];
        if (prev?.kind === 'punct' && (prev.value === '{' || prev.value === ',')) {
          keys.add(t.value);
        }
      }
    }
  }

  return { keys, values };
}

function extractChainedMethods(tokens: Token[], closeParenIdx: number): string[] {
  const chained: string[] = [];
  let idx = closeParenIdx + 1;
  while (idx < tokens.length) {
    const dot = tokens[idx];
    if (dot?.kind !== 'punct' || (dot.value !== '.' && dot.value !== '?.')) break;
    const method = tokens[idx + 1];
    if (method?.kind !== 'ident') break;
    chained.push(method.value);
    const maybeParen = tokens[idx + 2];
    if (maybeParen?.kind === 'punct' && maybeParen.value === '(') {
      idx = findMatchingClose(tokens, idx + 2, '(', ')') + 1;
    } else {
      idx += 2;
    }
  }
  return chained;
}

export function parseScript(filePath: string, content: string): ParsedScript {
  const lines = content.split(/\r?\n/);
  const { tokens, ignores, codeWithoutComments } = tokenize(content);

  const directives = new Set<string>();
  const imports = new Set<string>();
  const exports: ExportInfo[] = [];
  const calls: CallSite[] = [];
  const taggedTemplates: TaggedTemplate[] = [];

  // 1. Detect top-of-file directives ('use client', 'use server')
  for (let i = 0; i < Math.min(tokens.length, 6); i++) {
    const t = tokens[i]!;
    if (t.kind === 'string' && (t.value === 'use client' || t.value === 'use server')) {
      directives.add(t.value);
    } else if (t.kind !== 'punct' || t.value !== ';') {
      break;
    }
  }

  // 2. Track scope stacks (loops & functions) while walking tokens
  interface ScopeFrame {
    closeIndex: number;
    isLoop: boolean;
    functionName: string | null;
    isHandler: boolean;
  }
  const activeScopes: ScopeFrame[] = [];

  const isInLoop = (): boolean => activeScopes.some((s) => s.isLoop);
  const isInHandler = (): boolean => activeScopes.some((s) => s.isHandler);
  const currentFunction = (): string | null => {
    for (let k = activeScopes.length - 1; k >= 0; k--) {
      if (activeScopes[k]!.functionName) return activeScopes[k]!.functionName;
    }
    return null;
  };

  for (let i = 0; i < tokens.length; i++) {
    // Pop closed scopes
    while (activeScopes.length > 0 && activeScopes[activeScopes.length - 1]!.closeIndex < i) {
      activeScopes.pop();
    }

    const t = tokens[i]!;

    // Imports
    if (t.kind === 'ident' && t.value === 'import') {
      // Find the string module specifier on this import statement
      for (let j = i + 1; j < Math.min(tokens.length, i + 40); j++) {
        const jt = tokens[j]!;
        if (jt.kind === 'string') {
          imports.add(jt.value);
          break;
        }
        if (jt.kind === 'punct' && jt.value === ';') break;
      }
      continue;
    }

    // Exports
    if (t.kind === 'ident' && t.value === 'export') {
      const next = tokens[i + 1];
      if (!next) continue;

      if (next.kind === 'ident' && next.value === 'default') {
        exports.push({ name: 'default', kind: 'default', line: t.line, column: t.column });
        continue;
      }

      // export async function POST(...) or export function GET(...)
      let fnOffset = i + 1;
      if (tokens[fnOffset]?.kind === 'ident' && tokens[fnOffset]?.value === 'async') fnOffset++;
      if (tokens[fnOffset]?.kind === 'ident' && tokens[fnOffset]?.value === 'function') {
        const fnName = tokens[fnOffset + 1];
        if (fnName?.kind === 'ident') {
          const openParen = tokens[fnOffset + 2]?.value === '(' ? fnOffset + 2 : -1;
          let bodyText: string | undefined;
          if (openParen !== -1) {
            const closeParen = findMatchingClose(tokens, openParen, '(', ')');
            // Find opening brace of function body (skipping optional return type)
            for (let b = closeParen + 1; b < Math.min(tokens.length, closeParen + 25); b++) {
              if (tokens[b]?.kind === 'punct' && tokens[b]?.value === '{') {
                const closeBrace = findMatchingClose(tokens, b, '{', '}');
                bodyText = content.slice(tokens[b]!.start, tokens[closeBrace]!.end);
                activeScopes.push({
                  closeIndex: closeBrace,
                  isLoop: false,
                  functionName: fnName.value,
                  isHandler: HTTP_HANDLER_NAMES.has(fnName.value) || directives.has('use server'),
                });
                break;
              }
            }
          }
          exports.push({
            name: fnName.value,
            kind: 'function',
            line: fnName.line,
            column: fnName.column,
            ...(bodyText !== undefined ? { bodyText } : {}),
          });
        }
        continue;
      }

      // export const dynamic = 'force-dynamic' / export const maxDuration = 60 / export const POST = async () => {}
      if (next.kind === 'ident' && (next.value === 'const' || next.value === 'let')) {
        const varName = tokens[i + 2];
        if (varName?.kind === 'ident') {
          let eqIdx = i + 3;
          // Skip optional TS type annotation `: Type`
          while (eqIdx < Math.min(tokens.length, i + 15)) {
            if (tokens[eqIdx]?.kind === 'punct' && tokens[eqIdx]?.value === '=') break;
            eqIdx++;
          }
          const valTok = tokens[eqIdx + 1];
          let value: string | undefined;
          if (valTok && (valTok.kind === 'string' || valTok.kind === 'number' || valTok.kind === 'ident')) {
            value = valTok.value;
          }
          exports.push({
            name: varName.value,
            kind: 'const',
            line: varName.line,
            column: varName.column,
            ...(value !== undefined ? { value } : {}),
          });
          // Track arrow function handler scope if export const POST = async (...) => { ... }
          if (HTTP_HANDLER_NAMES.has(varName.value) || directives.has('use server')) {
            for (let a = eqIdx + 1; a < Math.min(tokens.length, eqIdx + 30); a++) {
              if (tokens[a]?.kind === 'punct' && tokens[a]?.value === '=>') {
                const bodyOpen = tokens[a + 1];
                if (bodyOpen?.kind === 'punct' && bodyOpen.value === '{') {
                  const closeBrace = findMatchingClose(tokens, a + 1, '{', '}');
                  activeScopes.push({
                    closeIndex: closeBrace,
                    isLoop: false,
                    functionName: varName.value,
                    isHandler: true,
                  });
                }
                break;
              }
            }
          }
        }
        continue;
      }
    }

    // Track `for (...) { ... }`, `while (...) { ... }`, `do { ... }` loop scopes
    if (t.kind === 'ident' && (t.value === 'for' || t.value === 'while')) {
      let p = i + 1;
      if (tokens[p]?.kind === 'ident' && tokens[p]?.value === 'await') p++;
      if (tokens[p]?.kind === 'punct' && tokens[p]?.value === '(') {
        const closeParen = findMatchingClose(tokens, p, '(', ')');
        const nextTok = tokens[closeParen + 1];
        if (nextTok?.kind === 'punct' && nextTok.value === '{') {
          const closeBrace = findMatchingClose(tokens, closeParen + 1, '{', '}');
          activeScopes.push({
            closeIndex: closeBrace,
            isLoop: true,
            functionName: null,
            isHandler: false,
          });
        }
      }
      continue;
    }

    if (t.kind === 'ident' && t.value === 'do') {
      const nextTok = tokens[i + 1];
      if (nextTok?.kind === 'punct' && nextTok.value === '{') {
        const closeBrace = findMatchingClose(tokens, i + 1, '{', '}');
        activeScopes.push({
          closeIndex: closeBrace,
          isLoop: true,
          functionName: null,
          isHandler: false,
        });
      }
      continue;
    }

    // Tagged template literal e.g. sql`SELECT * FROM users`
    if (t.kind === 'ident' && tokens[i + 1]?.kind === 'template') {
      const tpl = tokens[i + 1]!;
      taggedTemplates.push({
        tag: t.value,
        content: tpl.value,
        line: t.line,
        column: t.column,
      });
      continue;
    }

    // Function / method call or `new Constructor(...)`
    if (t.kind === 'punct' && t.value === '(' && i > 0) {
      const prev = tokens[i - 1]!;
      if (prev.kind !== 'ident') continue;
      // Ignore control-flow keywords and function declarations
      if (
        prev.value === 'if' ||
        prev.value === 'for' ||
        prev.value === 'while' ||
        prev.value === 'switch' ||
        prev.value === 'catch' ||
        prev.value === 'function' ||
        prev.value === 'return'
      ) {
        continue;
      }
      const beforePrev = tokens[i - 2];
      if (beforePrev?.kind === 'ident' && beforePrev.value === 'function') continue;

      // Reconstruct dotted callee chain backwards (e.g. openai.chat.completions.create)
      let chainStart = i - 1;
      const parts: string[] = [prev.value];
      while (chainStart >= 2) {
        const dot = tokens[chainStart - 1];
        const left = tokens[chainStart - 2];
        if (dot?.kind === 'punct' && (dot.value === '.' || dot.value === '?.') && left?.kind === 'ident') {
          parts.unshift(left.value);
          chainStart -= 2;
        } else {
          break;
        }
      }

      const isNew = tokens[chainStart - 1]?.kind === 'ident' && tokens[chainStart - 1]?.value === 'new';
      const callee = parts.join('.');
      const shortName = parts[parts.length - 1]!;
      const closeParen = findMatchingClose(tokens, i, '(', ')');
      const argText = content.slice(tokens[i]!.start + 1, tokens[closeParen]!.start);
      const { keys, values } = extractObjectKeysAndValues(tokens, i + 1, closeParen - 1);
      const chainedMethods = extractChainedMethods(tokens, closeParen);

      // Push loop scope if this call is `.map(...)`, `.forEach(...)`, etc.
      if (LOOP_ITERATOR_METHODS.has(shortName) && parts.length >= 2) {
        activeScopes.push({
          closeIndex: closeParen,
          isLoop: true,
          functionName: null,
          isHandler: false,
        });
      }

      calls.push({
        callee,
        shortName,
        isNew,
        line: prev.line,
        column: prev.column,
        argText,
        objectKeys: keys,
        objectValues: values,
        chainedMethods,
        inLoop: isInLoop(),
        inHandler: isInHandler(),
        enclosingFunction: currentFunction(),
        snippet: (lines[prev.line - 1] ?? '').trim(),
      });
    }
  }

  return {
    filePath,
    lines,
    codeWithoutComments,
    directives,
    imports,
    exports,
    calls,
    taggedTemplates,
    ignores,
  };
}
