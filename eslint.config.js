import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import react from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import prettier from 'eslint-config-prettier';

const pureModulesGlobs = [
  'src/rules/**/*.{ts,tsx}',
  'src/ai/**/*.{ts,tsx}',
  'src/dice/**/*.{ts,tsx}',
  'src/state/**/*.{ts,tsx}',
];

const pureModulesRestrictedImports = {
  paths: [
    { name: 'react', message: 'Pure modules (rules/ai/dice/state) must not import React.' },
    { name: 'react-dom', message: 'Pure modules must not import react-dom.' },
  ],
  patterns: [
    {
      group: ['react', 'react-dom', 'react/*', 'react-dom/*'],
      message: 'Pure modules (rules/ai/dice/state) must not import React.',
    },
    {
      group: ['../ui/*', '../../ui/*', '*/ui/*'],
      message: 'Pure modules must not depend on UI code.',
    },
  ],
};

export default tseslint.config(
  {
    ignores: [
      'dist/**',
      'node_modules/**',
      'coverage/**',
      'playwright-report/**',
      'test-results/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: {
        ...globals.browser,
        ...globals.es2022,
      },
    },
    settings: {
      react: { version: '19.0' },
    },
    plugins: {
      react,
      'react-hooks': reactHooks,
      'jsx-a11y': jsxA11y,
    },
    rules: {
      ...react.configs.recommended.rules,
      ...reactHooks.configs.recommended.rules,
      ...jsxA11y.configs.recommended.rules,
      'react/react-in-jsx-scope': 'off',
      'react/prop-types': 'off',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
  {
    files: pureModulesGlobs,
    rules: {
      'no-restricted-imports': ['error', pureModulesRestrictedImports],
      'no-restricted-globals': [
        'error',
        { name: 'window', message: 'Pure modules must not access window.' },
        { name: 'document', message: 'Pure modules must not access document.' },
        { name: 'localStorage', message: 'Pure modules must not access localStorage.' },
      ],
    },
  },
  {
    files: ['tests/**/*.{ts,tsx}', 'src/**/*.test.{ts,tsx}', 'vitest.setup.ts'],
    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.node,
      },
    },
    rules: {
      'no-restricted-imports': 'off',
      'no-restricted-globals': 'off',
    },
  },
  {
    files: ['*.config.{ts,js,mjs}', 'vitest.config.ts', 'vite.config.ts', 'playwright.config.ts'],
    languageOptions: {
      globals: {
        ...globals.node,
      },
    },
  },
  {
    // Build / icon-generation scripts run on Node directly. They need
    // the Node globals and may use CommonJS `require` (build-polyfills
    // is preloaded via `node --require` so it must be CJS).
    files: ['scripts/**/*.{js,mjs,cjs}'],
    languageOptions: {
      sourceType: 'module',
      globals: {
        ...globals.node,
      },
    },
    rules: {
      '@typescript-eslint/no-require-imports': 'off',
    },
  },
  prettier
);
