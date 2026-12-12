import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTypescript from 'eslint-config-next/typescript';

const libImportMessage = 'src/lib에서는 react와 next를 import하지 않는다 (AGENTS.md)';
const libLayerImportMessage = 'src/lib에서는 components, app, services를 import할 수 없습니다.';
const libLayerImportPattern = String.raw`^(?:@/|(?:\.{1,2}/)*\.\./(?:src/)?)(?:components|app|services)(?:/|$)`;
const react = nextVitals.find(({ plugins }) => plugins?.react).plugins.react;

export default defineConfig([
  ...nextVitals,
  ...nextTypescript,
  globalIgnores(['.next/**', 'out/**', 'coverage/**', 'node_modules/**', 'next-env.d.ts', '.claude/**']),
  {
    files: ['src/**'],
    plugins: { react },
    rules: { 'react/no-danger': 'error' },
  },
  {
    files: ['src/lib/**/*.{ts,tsx,js,jsx,mjs,cjs}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: ['react', 'react-dom', 'next'].map((name) => ({ name, message: libImportMessage })),
          patterns: [
            { group: ['react/*', 'react-dom/*', 'next/*'], message: libImportMessage },
            { regex: libLayerImportPattern, caseSensitive: true, message: libLayerImportMessage },
          ],
        },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: 'ImportExpression[source.value=/^(?:react|react-dom|next)(?:$|\\x2F)/]',
          message: libImportMessage,
        },
        {
          selector: `ImportExpression[source.value=/${libLayerImportPattern.replaceAll('/', '\\x2F')}/]`,
          message: libLayerImportMessage,
        },
        {
          selector: 'ImportExpression:not([source.type="Literal"][source.value=type(string)])',
          message: 'src/lib에서 동적 import의 경로는 문자열 리터럴로 작성해야 합니다.',
        },
        {
          selector: 'CallExpression[callee.type="Identifier"][callee.name="require"]',
          message: 'src/lib에서는 require() 대신 ESM import를 사용해야 합니다.',
        },
      ],
    },
  },
]);
