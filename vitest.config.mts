import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['**/*.test.ts'],
    // 第一次執行要下載 mongod，預設的 10 秒不夠
    hookTimeout: 120_000,
    // config/passport.ts 在載入時就讀這些變數
    env: {
      JWT_SECRET: 'test-secret',
      GITHUB_CLIENT_ID: 'test-client-id',
      GITHUB_CLIENT_SECRET: 'test-client-secret',
    },
  },
});
