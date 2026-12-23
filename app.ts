import express from 'express';
import session from 'express-session';
import mongoose from 'mongoose';
import cors from 'cors';
import * as dotenv from 'dotenv';

dotenv.config();

import { userRouter, codeRouter } from './routes';
import passport from './config/passport';

const port = 3000;
const app = express();

app.use(express.urlencoded({ extended: false }));
app.use(express.json());
app.use(cors());
app.use(session({
  secret: 'code-immediate',
  resave: false,
  saveUninitialized: true,
}));
app.use(passport.initialize());
app.use(passport.session());
app.use(userRouter);
app.use(codeRouter);

mongoose
  .connect(process.env.MONGODB_URI || 'mongodb://localhost/code-immediate')
  .then(() => console.log('connected to database'));

app.listen(port, () => {
  console.log(`server is listening on port ${port}`);
});

export default app;