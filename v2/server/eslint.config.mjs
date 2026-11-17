import { nodeConfig } from '../eslint.config.base.mjs';

export default nodeConfig(import.meta.dirname, ['src/**/*.ts', 'drizzle.config.ts']);
