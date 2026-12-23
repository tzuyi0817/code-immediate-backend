import { basic, ignorePatterns } from '@component-hook/oxlint-config';
import { defineConfig } from 'oxlint';

export default defineConfig({
  extends: [basic],
  ignorePatterns,
  env: {
    builtin: true,
    node: true,
  },
});
