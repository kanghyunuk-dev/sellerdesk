import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTypescript from 'eslint-config-next/typescript';

const libImportMessage = 'src/lib에서는 react와 next를 import하지 않는다 (AGENTS.md)';

export default defineConfig([
  ...nextVitals,
  ...nextTypescript,
  globalIgnores(['.next/**', 'out/**', 'coverage/**', 'node_modules/**', 'next-env.d.ts']),
  {
    files: ['src/lib/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: ['react', 'react-dom', 'next'].map((name) => ({ name, message: libImportMessage })),
          patterns: [{ group: ['react/*', 'react-dom/*', 'next/*'], message: libImportMessage }],
        },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: 'ImportExpression[source.value=/^(?:react|react-dom|next)(?:$|\\x2F)/]',
          message: libImportMessage,
        },
      ],
    },
  },
]);
