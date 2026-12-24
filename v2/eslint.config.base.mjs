import js from '@eslint/js';
import stylistic from '@stylistic/eslint-plugin';
import eslintConfigPrettier from 'eslint-config-prettier/flat';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';

/** Rule set shared by every workspace. Workspace configs add their own plugins and layer rules. */
export const sharedExtends = [js.configs.recommended, tseslint.configs.recommendedTypeChecked];

export const sharedPlugins = { '@stylistic': stylistic };

export const restrictedSyntax = [
  {
    selector: 'SpreadElement > ConditionalExpression',
    message: 'No conditional spreads. Build the object/array with `if` + assignment/push, or a typed helper.',
  },
  {
    selector: 'SpreadElement > LogicalExpression',
    message: 'No `...(cond && x)` spreads. Build the object/array with `if` + assignment/push.',
  },
  {
    selector: 'TSAsExpression > TSNeverKeyword',
    message: '`as never` hides a type error. Fix the type or add a type guard.',
  },
];

export const sharedRules = {
  // Code shape: nudges, not gates. Warnings point at the pattern; use judgement.
  curly: ['error', 'all'],
  'no-nested-ternary': 'warn',
  'no-else-return': 'warn',
  'max-lines': ['warn', { max: 400, skipBlankLines: true, skipComments: true }],
  'no-restricted-syntax': ['warn', ...restrictedSyntax],

  // TypeScript
  '@typescript-eslint/no-non-null-assertion': 'warn',
  '@typescript-eslint/no-unused-vars': [
    'error',
    {
      argsIgnorePattern: '^_',
      varsIgnorePattern: '^_',
      destructuredArrayIgnorePattern: '^_',
      ignoreRestSiblings: true,
    },
  ],
  '@typescript-eslint/no-namespace': ['error', { allowDeclarations: true }],
  '@typescript-eslint/consistent-type-imports': [
    'error',
    { prefer: 'type-imports', fixStyle: 'separate-type-imports' },
  ],
  '@typescript-eslint/consistent-type-exports': 'error',
  '@typescript-eslint/switch-exhaustiveness-check': ['error', { considerDefaultExhaustiveForUnions: true }],

  // Consistent whitespace
  '@stylistic/no-multiple-empty-lines': ['error', { max: 1, maxBOF: 0, maxEOF: 0 }],
  '@stylistic/padding-line-between-statements': [
    'error',
    // Keep consecutive variable declarations together.
    { blankLine: 'any', prev: ['const', 'let'], next: ['const', 'let'] },
    // Separate variable declarations from subsequent operations.
    { blankLine: 'always', prev: ['const', 'let'], next: '*' },
    // Separate return statements from preceding operations.
    { blankLine: 'always', prev: '*', next: 'return' },
    // Separate function and class declarations from surrounding code.
    { blankLine: 'always', prev: '*', next: ['function', 'class'] },
    { blankLine: 'always', prev: ['function', 'class'], next: '*' },
  ],
};

/** Complete config for a non-React workspace (server, Vera, shared). */
export function nodeConfig(tsconfigRootDir, files = ['**/*.ts']) {
  return defineConfig([
    { ignores: ['dist/**', 'coverage/**', 'node_modules/**', '**/migrations/**'] },
    {
      files,
      extends: [...sharedExtends, eslintConfigPrettier],
      languageOptions: { parserOptions: { projectService: true, tsconfigRootDir } },
      plugins: sharedPlugins,
      rules: sharedRules,
    },
  ]);
}
