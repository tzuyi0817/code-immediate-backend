/** @type {import('lint-staged').Configuration} */

export default {
  '*.ts': () => 'pnpm typecheck',
  '*.{ts,mts,js,mjs,json,yml,yaml,md}': () => ['pnpm lint', 'pnpm format'],
};
