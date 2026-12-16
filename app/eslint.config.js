import js from '@eslint/js';
import svelte from 'eslint-plugin-svelte';
import globals from 'globals';
import ts from 'typescript-eslint';

export default ts.config(
  { ignores: ['dist/', 'node_modules/', 'test-results/', 'playwright-report/'] },
  js.configs.recommended,
  ...ts.configs.strict,
  ...svelte.configs.recommended,
  {
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
  },
  {
    files: ['**/*.svelte', '**/*.svelte.ts'],
    languageOptions: { parserOptions: { parser: ts.parser } },
  },
  {
    // The screens use only the services layer (API 1 point 1 and 5).
    files: ['src/App.svelte', 'src/lib/schermen/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['**/kern', '**/kern/**'], message: 'Schermen gebruiken alleen de dienstenlaag (docs/API.md 1).' },
            { group: ['n3', '@comunica/*', 'shacl-engine', '@traqula/*'], message: 'Schermen gebruiken alleen de dienstenlaag (docs/API.md 1).' },
            { group: ['../diensten/*'], message: 'Importeer uit de ingang van de dienstenlaag: ../diensten (docs/API.md 1).' },
          ],
        },
      ],
    },
  },
);
