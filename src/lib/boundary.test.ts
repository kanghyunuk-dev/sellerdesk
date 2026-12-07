import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

const eslint = new ESLint();
const libPath = 'src/lib/__boundary__.ts';

describe('lib 모듈의 import 경계', { timeout: 30_000 }, () => {
  it.each([
    ['react', "import { useState } from 'react';"],
    ['next/link', "import Link from 'next/link';"],
    ['react-dom', "import { createPortal } from 'react-dom';"],
    ['next', "import { notFound } from 'next';"],
    ['react/jsx-runtime', "import { jsx } from 'react/jsx-runtime';"],
  ])('lib에서 %s import를 금지한다', async (_module, code) => {
    const [result] = await eslint.lintText(code, { filePath: libPath });

    expect(result.messages).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ ruleId: 'no-restricted-imports', severity: 2 }),
      ]),
    );
  });

  it('컴포넌트에서 react import를 허용한다', async () => {
    const [result] = await eslint.lintText("import { useState } from 'react';", {
      filePath: 'src/components/__boundary__.tsx',
    });

    expect(result.messages.some(({ ruleId }) => ruleId === 'no-restricted-imports')).toBe(false);
  });

  it('lib의 TSX 파일에서 react import를 금지한다', async () => {
    const [result] = await eslint.lintText("import { useState } from 'react';", {
      filePath: 'src/lib/__boundary__.tsx',
    });

    expect(result.messages).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ ruleId: 'no-restricted-imports', severity: 2 }),
      ]),
    );
  });

  it.each(['react', 'react/jsx-runtime', 'react-dom', 'react-dom/client', 'next', 'next/navigation'])(
    'lib에서 %s 동적 import를 금지한다',
    async (moduleName) => {
      const [result] = await eslint.lintText(`export const load = () => import('${moduleName}');`, {
        filePath: libPath,
      });

      expect(result.messages).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ ruleId: 'no-restricted-syntax', severity: 2 }),
        ]),
      );
    },
  );

  it.each(['exceljs', 'reactive', 'react-dom-extra', 'next-extra'])(
    'lib에서 %s 동적 import를 허용한다',
    async (moduleName) => {
      const [result] = await eslint.lintText(`export const load = () => import('${moduleName}');`, {
        filePath: libPath,
      });

      expect(result.messages.some(({ ruleId }) => ruleId === 'no-restricted-syntax')).toBe(false);
    },
  );

  it('lib에서 require로 react를 불러오면 오류가 발생한다', async () => {
    const [result] = await eslint.lintText("export const r = require('react');", {
      filePath: libPath,
    });

    expect(result.messages.some(({ severity }) => severity === 2)).toBe(true);
  });

  it('컴포넌트에서 react 동적 import를 허용한다', async () => {
    const [result] = await eslint.lintText("export const load = () => import('react');", {
      filePath: 'src/components/__boundary__.tsx',
    });

    expect(result.messages.some(({ ruleId }) => ruleId === 'no-restricted-syntax')).toBe(false);
  });
});
