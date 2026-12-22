// @vitest-environment node
import { ESLint } from 'eslint';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('..', import.meta.url));

describe('TypeScript strictness', () => {
  it.each(['tsconfig.app.json', 'tsconfig.node.json'])(
    'is enabled in %s',
    (file) => {
      const read = ts.readConfigFile(`${root}${file}`, (path) =>
        ts.sys.readFile(path),
      );
      const config: unknown = read.config;
      const { options } = ts.parseJsonConfigFileContent(config, ts.sys, root);

      expect(options).toMatchObject({
        strict: true,
        noImplicitAny: true,
        noUncheckedIndexedAccess: true,
        noImplicitOverride: true,
      });
    },
  );

  it('makes ESLint reject explicit any', async () => {
    const eslint = new ESLint({ cwd: root });

    const [result] = await eslint.lintText('export const value: any = 1;\n', {
      filePath: `${root}src/main.tsx`,
    });

    expect(result?.messages.map((message) => message.ruleId)).toContain(
      '@typescript-eslint/no-explicit-any',
    );
  }, 30_000);
});
