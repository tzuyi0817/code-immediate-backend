import express from 'express';
import session from 'express-session';
import cors from 'cors';

import { userRouter, codeRouter } from './routes';
import { passport } from './config/passport';

// 預設錯誤處理會印出整個 error 物件，body 解析錯誤的物件含原始內容（可能有明文密碼）
const bodyErrorHandler: express.ErrorRequestHandler = (error, _req, res, next) => {
  // 只有 body-parser 的錯誤帶有字串 type，其他錯誤維持預設處理
  if (typeof error.type !== 'string') return next(error);

  console.error(`invalid request body: ${error.type}`);
  res.status(error.status).json({ status: 'error', message: 'Invalid request body' });
};

/** 建立 Express app；不連線資料庫也不 listen，讓測試可以直接對 app 發請求 */
export function createApp() {
  const app = express();

  app.use(express.urlencoded({ extended: false }));
  app.use(express.json());

  // 請求沒有 body 時不再預設為空物件，這裡補回以維持 controller 的解構行為
  app.use((req, _res, next) => {
    req.body ??= {};
    next();
  });

  app.use(cors());
  app.use(
    session({
      secret: 'code-immediate',
      resave: false,
      saveUninitialized: true,
    }),
  );
  app.use(passport.initialize());
  app.use(passport.session());
  app.use(userRouter);
  app.use(codeRouter);
  app.use(bodyErrorHandler);

  return app;
}
