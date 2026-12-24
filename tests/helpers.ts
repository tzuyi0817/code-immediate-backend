import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { afterAll, afterEach, beforeAll } from 'vitest';

import { User } from '../models/user';

/** 在目前的測試檔啟用記憶體內的 MongoDB，每個測試結束後清空資料 */
export function useTestDatabase() {
  let mongod: MongoMemoryServer | undefined;

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    await mongoose.connect(mongod.getUri());
  });

  afterEach(async () => {
    await mongoose.connection.dropDatabase();
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongod?.stop();
  });
}

/** 建立使用者，回傳 id 與可直接放進 Authorization 標頭的值 */
export async function createTestUser(account = 'tester') {
  const user = await User.create({ account, password: 'hashed-password' });
  const token = jwt.sign({ id: user.id }, process.env.JWT_SECRET!);

  return { id: user.id as string, authorization: `Bearer ${token}` };
}
