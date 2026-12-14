import { describe, expect, it } from 'vitest';
import { getCronMinIntervalMinutes, parseScript, scanSource } from '../src/core/index.js';

describe('JS/TS structural lexer', () => {
  it('ignores calls inside line comments, block comments, and string literals', () => {
    const code = `
      // generateText({ model: 'gpt-4o', prompt: 'hi' })
      /* openai.chat.completions.create({ model: 'gpt-4o', messages: [] }) */
      const doc = "generateText({ model: 'gpt-4o' })";
      export const ok = true;
    `;
    const result = scanSource('src/doc.ts', code);
    expect(result.findings).toHaveLength(0);
  });

  it('handles regex literals and division operators cleanly without hanging', () => {
    const code = `
      const ratio = 100 / 2 / 5;
      const re = /https?:\\/\\/[^\\s]+/gi;
      const out = await generateText({ model: 'gpt-4o', prompt: 'hi', maxOutputTokens: 200, abortSignal: AbortSignal.timeout(5000) });
    `;
    const parsed = parseScript('src/re.ts', code);
    expect(parsed.calls.some((c) => c.callee === 'generateText')).toBe(true);
    expect(scanSource('src/re.ts', code).findings).toHaveLength(0);
  });

  it('respects inline meterlint-ignore and meterlint-ignore-file directives', () => {
    const code = `
      // meterlint-ignore ai/missing-max-tokens, ai/missing-timeout: intentional test
      await generateText({ model: 'gpt-4o', prompt: 'hello' });
    `;
    expect(scanSource('src/ignored.ts', code).findings).toHaveLength(0);

    const fileIgnored = `
      /* meterlint-ignore-file */
      await generateText({ model: 'gpt-4o', prompt: 'hello' });
    `;
    expect(scanSource('src/ignored-file.ts', fileIgnored).findings).toHaveLength(0);
  });

  it('runs in linear time O(n) on 100 KB adversarial input (ReDoS-safe)', () => {
    const adversarial = 'const x = "' + 'a'.repeat(1000) + '"; // ' + '/*'.repeat(500) + '\n';
    const big = adversarial.repeat(60); // > 120 KB
    const start = performance.now();
    const parsed = parseScript('src/big.ts', big);
    const elapsed = performance.now() - start;
    expect(parsed.lines.length).toBeGreaterThan(50);
    expect(elapsed).toBeLessThan(200);
  });

  it('computes cron minimum intervals accurately', () => {
    expect(getCronMinIntervalMinutes('* * * * *')).toBe(1);
    expect(getCronMinIntervalMinutes('*/5 * * * *')).toBe(5);
    expect(getCronMinIntervalMinutes('0,3,6 * * * *')).toBe(3);
    expect(getCronMinIntervalMinutes('0 * * * *')).toBe(60);
    expect(getCronMinIntervalMinutes('0 3 * * *')).toBe(60);
  });
});
