import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

const eslint = new ESLint();
const libPath = 'src/lib/__boundary__.ts';

describe('lib 모듈의 import 경계', () => {
  it.each([
    ['react', "import { useState } from 'react';"],
    ['next/link', "import Link from 'next/link';"],
    ['react-dom', "import { createPortal } from 'react-dom';"],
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
});
