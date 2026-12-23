/** @type {import('lint-staged').Configuration} */

const lint = 'oxlint --fix --no-error-on-unmatched-pattern';
const format = 'oxfmt --no-error-on-unmatched-pattern';

export default {
  '*.ts': [lint, format, () => 'pnpm typecheck'],
  '*.{mts,js,mjs}': [lint, format],
  '*.{json,yml,yaml,md}': format,
};
