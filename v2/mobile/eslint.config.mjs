import pluginQuery from '@tanstack/eslint-plugin-query';
import eslintConfigPrettier from 'eslint-config-prettier/flat';
import react from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';
import { defineConfig } from 'eslint/config';
import globals from 'globals';

import { sharedExtends, sharedPlugins, sharedRules } from '../eslint.config.base.mjs';

export default defineConfig([
  {
    ignores: ['dist/**', 'coverage/**', 'node_modules/**', '.expo/**', 'expo-env.d.ts'],
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    extends: [
      ...sharedExtends,
      react.configs.flat.recommended,
      react.configs.flat['jsx-runtime'],
      reactHooks.configs.flat.recommended,
      eslintConfigPrettier,
    ],
    languageOptions: {
      globals: { ...globals.browser, ...globals.node },
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    settings: {
      react: { version: 'detect' },
    },
    plugins: {
      '@tanstack/query': pluginQuery,
      ...sharedPlugins,
    },
    rules: {
      ...sharedRules,
      ...pluginQuery.configs['flat/recommended'][0].rules,
      'react/no-array-index-key': 'warn',
      'react/jsx-no-useless-fragment': 'warn',
    },
  },
]);
