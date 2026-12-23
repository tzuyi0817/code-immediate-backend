import 'dotenv/config';
import mongoose from 'mongoose';

import { createApp } from './create-app';

const port = 3000;
const app = createApp();

mongoose
  .connect(process.env.MONGODB_URI || 'mongodb://localhost/code-immediate')
  .then(() => console.info('connected to database'));

app.listen(port, error => {
  if (error) throw error;

  console.info(`server is listening on port ${port}`);
});

// oxlint-disable-next-line import/no-default-export -- Vercel 以 default export 作為進入點
export default app;
