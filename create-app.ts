import express from 'express';
import session from 'express-session';
import cors from 'cors';

import { userRouter, codeRouter } from './routes';
import { MAX_BODY_SIZE } from './config/code';
import { passport } from './config/passport';

// 預設錯誤處理會印出整個 error 物件，body 解析錯誤的物件含原始內容（可能有明文密碼）
const bodyErrorHandler: express.ErrorRequestHandler = (error, _req, res, next) => {
  // 只有 body-parser 的錯誤帶有字串 type，其他錯誤維持預設處理
  if (typeof error.type !== 'string') return next(error);

  console.error(`invalid request body: ${error.type}`);

  if (error.type === 'entity.too.large') {
    return res.status(413).json({
      status: 'error',
      code: 'PAYLOAD_TOO_LARGE',
      message: `Request body exceeds the ${MAX_BODY_SIZE.toUpperCase()} limit.`,
    });
  }

  res.status(error.status).json({ status: 'error', message: 'Invalid request body' });
};

/** 建立 Express app；不連線資料庫也不 listen，讓測試可以直接對 app 發請求 */
export function createApp() {
  const app = express();

  // 必須在 body 解析之前，解析失敗（例如 413）的回應才會帶 CORS 標頭，跨來源的前端才讀得到
  app.use(cors());
  app.use(express.urlencoded({ extended: false, limit: MAX_BODY_SIZE }));
  app.use(express.json({ limit: MAX_BODY_SIZE }));

  // 請求沒有 body 時不再預設為空物件，這裡補回以維持 controller 的解構行為
  app.use((req, _res, next) => {
    req.body ??= {};
    next();
  });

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
