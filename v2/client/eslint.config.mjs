import pluginQuery from '@tanstack/eslint-plugin-query';
import eslintConfigPrettier from 'eslint-config-prettier/flat';
import boundaries from 'eslint-plugin-boundaries';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import react from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';
import tailwind from 'eslint-plugin-tailwindcss';
import { defineConfig } from 'eslint/config';
import globals from 'globals';
import { restrictedSyntax, sharedExtends, sharedPlugins, sharedRules } from '../eslint.config.base.mjs';

const AXIOS = {
  name: 'axios',
  message: 'Use `api` from @/app/shared/utils/api-request inside a feature api.ts.',
};
const REACT = { name: 'react', message: 'This layer must not depend on React.' };
const TANSTACK = { name: '@tanstack/react-query', message: 'This layer must not depend on TanStack Query.' };

/** A `no-restricted-imports` block for one layer; always includes the axios ban. */
function layer(files, { paths = [], patterns = [] }, ignores = []) {
  return {
    files,
    ignores,
    rules: { 'no-restricted-imports': ['error', { paths: [AXIOS, ...paths], patterns }] },
  };
}

export default defineConfig([
  {
    ignores: ['dist/**', 'coverage/**', 'node_modules/**'],
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    extends: [
      ...sharedExtends,
      tailwind.configs.recommended,
      react.configs.flat.recommended,
      react.configs.flat['jsx-runtime'],
      reactHooks.configs.flat.recommended,
      jsxA11y.flatConfigs.recommended,
      eslintConfigPrettier,
    ],
    languageOptions: {
      globals: globals.browser,
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    settings: {
      react: {
        version: 'detect',
      },
      tailwindcss: {
        cssConfigPath: './src/styles/globals.css',
      },
      'boundaries/elements': [
        { type: 'shared', pattern: 'src/app/shared/**' },
        { type: 'feature', pattern: 'src/app/pages/*/**' },
      ],
    },
    plugins: {
      boundaries,
      '@tanstack/query': pluginQuery,
      ...sharedPlugins,
    },
    rules: {
      ...boundaries.configs.recommended.rules,
      ...pluginQuery.configs['flat/recommended'][0].rules,

      // Architecture
      'boundaries/dependencies': [
        'error',
        {
          default: 'allow',
          policies: [
            // Shared code never depends on a feature. Layer rules inside features are below (no-restricted-imports).
            {
              from: { element: { type: 'shared' } },
              disallow: { to: { element: { type: 'feature' } } },
            },
          ],
        },
      ],

      ...sharedRules,
      'no-restricted-syntax': [
        'warn',
        ...restrictedSyntax,
        {
          selector: "ConditionalExpression[test.operator='instanceof'][test.right.name='Error']",
          message: 'Use getErrorMessage(cause, fallback) from @/app/shared/utils/error-message.',
        },
      ],

      // React
      'react/no-array-index-key': 'warn',
      'react/jsx-no-useless-fragment': 'warn',

      // Tailwind
      'tailwindcss/enforces-canonical-classname': 'warn',
      'tailwindcss/enforces-shorthand': 'warn',
      'tailwindcss/no-custom-classname': 'off',
      'tailwindcss/classnames-order': 'off',
    },
  },

  // Layers inside a feature. Dependency direction: components → hooks → queries → api; lib/ is pure.
  // Each block restates the axios ban because a later `no-restricted-imports` replaces an earlier one.
  layer(['src/**/*.{ts,tsx}'], {}, ['src/app/shared/utils/api-request.ts']),
  layer(['src/app/pages/**/api.ts'], {
    paths: [REACT, TANSTACK],
    patterns: [{ regex: '/(hooks|components|lib)/|/queries$', message: 'api.ts only sends requests.' }],
  }),
  layer(['src/app/pages/**/queries.ts'], {
    paths: [REACT],
    patterns: [
      { regex: '/(hooks|components)/', message: 'queries.ts only combines keys with api functions.' },
    ],
  }),
  layer(['src/app/pages/**/hooks/**/*.ts'], {
    patterns: [
      { regex: '^@/app/pages/.*/components/', message: 'Hooks must not depend on feature components.' },
    ],
  }),
  layer(['src/app/pages/**/lib/**/*.ts'], {
    paths: [REACT, TANSTACK],
    patterns: [
      { regex: '^react-', message: 'lib/ must stay framework-free.' },
      {
        regex: '/(hooks|components)/|/(api|queries)$',
        message: 'lib/ is pure logic; it imports types and other lib only.',
      },
    ],
  }),
  layer(
    [
      'src/app/pages/**/components/**/*.tsx',
      'src/app/pages/**/page.tsx',
      'src/app/pages/**/widgets/**/*.tsx',
    ],
    {
      paths: [
        {
          name: '@tanstack/react-query',
          importNames: ['useQuery', 'useMutation', 'useQueryClient', 'useSuspenseQuery', 'useQueries'],
          message: 'Wrap queries in hooks/use-x-queries.ts and mutations in hooks/use-x-mutations.ts.',
        },
      ],
      patterns: [
        { regex: '/(api|queries)$', message: 'Components use hooks; only hooks import api.ts / queries.ts.' },
      ],
    },
  ),
]);
