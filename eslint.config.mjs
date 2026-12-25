import js from '@eslint/js';
import globals from 'globals';
import react from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';
import prettier from 'eslint-config-prettier';

export default [
    {
        ignores: [
            'node_modules/',
            'out/',
            'dist/',
            'build/',
            'coverage/',
            'test-results/',
            '.claude/',
            'spikes/', // throwaway experiments, not shipped
        ],
    },
    js.configs.recommended,
    {
        languageOptions: {
            ecmaVersion: 'latest',
            sourceType: 'module',
            parserOptions: { ecmaFeatures: { jsx: true } },
        },
        rules: {
            'no-console': 'error',
            'no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
        },
    },
    // Electron main process, preload script, build and tool config: Node.
    {
        files: ['src/main/**', 'src/preload/**', 'src/shared/**', '*.config.{js,mjs}'],
        languageOptions: { globals: { ...globals.node } },
    },
    // Playwright tests run in Node but also pass functions to the page (window, document).
    {
        files: ['test/e2e/**'],
        languageOptions: { globals: { ...globals.node, ...globals.browser } },
    },
    // Renderer: browser, React.
    {
        files: ['src/renderer/**/*.{js,jsx}'],
        plugins: { react, 'react-hooks': reactHooks },
        languageOptions: { globals: { ...globals.browser } },
        settings: { react: { version: '17' } },
        rules: {
            ...react.configs.recommended.rules,
            ...react.configs['jsx-runtime'].rules,
            'react/prop-types': 'error',
            'react-hooks/rules-of-hooks': 'error',
            'react-hooks/exhaustive-deps': 'warn',
        },
    },
    // Unit tests
    {
        files: ['src/**/*.test.{js,jsx}', 'test/setup.js'],
        languageOptions: { globals: { ...globals.node, ...globals.browser } },
    },
    prettier,
];
