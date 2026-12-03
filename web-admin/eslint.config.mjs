import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTypeScript from 'eslint-config-next/typescript';
import prettierRecommended from 'eslint-plugin-prettier/recommended';

export default defineConfig([
  globalIgnores([
    '.next/**',
    'node_modules/**',
    'coverage/**',
    'playwright-report/**',
    'test-results/**',
    'next-env.d.ts',
    'src/api/schema.d.ts',
  ]),
  ...nextVitals,
  ...nextTypeScript,
  prettierRecommended,
  {
    files: ['**/*.ts', '**/*.tsx'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      'import/no-duplicates': 'error',
      'no-console': ['warn', { allow: ['warn', 'error'] }],
      'no-restricted-syntax': [
        'error',
        {
          selector: 'Literal[value=/#[0-9a-fA-F]{6}\b/]',
          message: 'Use theme tokens instead of hex colours.',
        },
      ],
    },
  },
  {
    files: ['scripts/**/*.mjs', '*.config.*'],
    rules: { 'no-console': 'off' },
  },
  {
    // The BFF's structured logger is the one place that writes info lines to stdout.
    files: ['src/lib/bff/log.ts'],
    rules: { 'no-console': ['warn', { allow: ['info', 'warn', 'error'] }] },
  },
]);
