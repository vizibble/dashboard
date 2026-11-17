/** Shared Prettier config. Workspaces that need more (e.g. client's Tailwind plugin) spread this. */
/** @type {import('prettier').Config} */
export default {
  semi: true,
  singleQuote: true,
  trailingComma: 'all',
  printWidth: 110,
  tabWidth: 2,
  useTabs: false,
  bracketSpacing: true,
  bracketSameLine: false,
  arrowParens: 'always',
  endOfLine: 'lf',
  plugins: ['prettier-plugin-organize-imports', 'prettier-plugin-sh'],
  overrides: [
    { files: ['Dockerfile*', '*.Dockerfile'], options: { parser: 'dockerfile' } },
    { files: ['*.sh', '*.bash'], options: { parser: 'sh' } },
  ],
};
