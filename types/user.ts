import type { HydratedDocument } from 'mongoose';

export interface IUser {
  account: string;
  password: string;
}

export type User = HydratedDocument<IUser>;
