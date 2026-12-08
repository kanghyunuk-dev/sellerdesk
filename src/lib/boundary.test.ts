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

  it('lib의 MJS 파일에서 react import를 금지한다', async () => {
    const [result] = await eslint.lintText("import React from 'react';", {
      filePath: 'src/lib/__boundary__.mjs',
    });

    expect(result.messages).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ ruleId: 'no-restricted-imports', severity: 2 }),
      ]),
    );
  });

  it.each([
    ["import { Card } from '@/components/Card';", libPath],
    ["import { Card } from '../components/Card';", libPath],
    ["import Page from '@/app/page';", libPath],
    ["import { summarize } from '@/services/gemini';", libPath],
    ["import { summarize } from '../../services/gemini';", 'src/lib/report/__boundary__.ts'],
  ])('lib 외부 계층의 정적 import를 금지한다 (%s)', async (code, filePath) => {
    const [result] = await eslint.lintText(code, { filePath });

    expect(result.messages).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ ruleId: 'no-restricted-imports', severity: 2 }),
      ]),
    );
  });

  it.each([
    'await import(`react`);',
    "const moduleName = 'exceljs'; await import(moduleName);",
    "await import('@/services/gemini');",
    "await import('../components/Card');",
  ])('lib에서 제한된 동적 import를 금지한다 (%s)', async (code) => {
    const [result] = await eslint.lintText(code, { filePath: libPath });

    expect(result.messages).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ ruleId: 'no-restricted-syntax', severity: 2 }),
      ]),
    );
  });

  it.each([
    "import { toKrw } from '@/lib/metrics/fx';",
    "import { toKrw } from './fx';",
    "import { toKrw } from '../metrics/fx';",
    "import type { Dataset } from '@/types';",
    "await import('exceljs');",
  ])('lib 내부와 타입 및 패키지 import를 허용한다 (%s)', async (code) => {
    const [result] = await eslint.lintText(code, { filePath: 'src/lib/metrics/__boundary__.ts' });

    expect(result.messages.some(({ fatal, ruleId }) =>
      fatal || ruleId === 'no-restricted-imports' || ruleId === 'no-restricted-syntax',
    )).toBe(false);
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

  it.each([
    ["const React = require('react');", 'src/lib/__boundary__.cjs'],
    ["require('../components/Card');", libPath],
  ])('lib에서 require 호출을 금지한다 (%s)', async (code, filePath) => {
    const [result] = await eslint.lintText(code, { filePath });

    expect(result.messages).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ ruleId: 'no-restricted-syntax', severity: 2 }),
      ]),
    );
  });

  it('컴포넌트에서 react 동적 import를 허용한다', async () => {
    const [result] = await eslint.lintText("export const load = () => import('react');", {
      filePath: 'src/components/__boundary__.tsx',
    });

    expect(result.messages.some(({ ruleId }) => ruleId === 'no-restricted-syntax')).toBe(false);
  });
});

it('컴포넌트에서 dangerouslySetInnerHTML을 금지한다', async () => {
  const [result] = await eslint.lintText('<div dangerouslySetInnerHTML={{ __html: x }} />', {
    filePath: 'src/components/__boundary__.tsx',
  });

  expect(result.messages).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ ruleId: 'react/no-danger', severity: 2 }),
    ]),
  );
});
