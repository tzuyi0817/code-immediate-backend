import type { Types } from 'mongoose';

/** 舊的四格格式沒有 `schemaVersion` 與 `files`；檔案樹格式沒有四格 */
export interface ICode {
  title: string;
  HTML?: CodeMap;
  CSS?: CodeMap;
  JS?: CodeMap;
  VUE?: CodeMap;
  files?: CodeFile[];
  schemaVersion?: number;
  codeTemplate: CodeTemplate;
  userId: Types.ObjectId;
}

export interface CodeMap {
  language: string;
  content: string;
  resources?: string[];
}

export interface CodeFile {
  /** 以 `/` 分隔的相對路徑，例如 `src/main.ts` */
  path: string;
  content: string;
}

export type CodeModel = 'HTML' | 'CSS' | 'JS' | 'VUE';
export type CodeTemplate = 'ES6' | 'Vue' | 'VueSFC' | 'React' | 'Angular' | 'SolidJs' | 'RxJS';
