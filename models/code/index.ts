import { Schema, model } from 'mongoose';
import type { ICode, CodeFile, CodeMap } from '../../types/code';

const codeMapSchema = new Schema<CodeMap>(
  {
    language: {
      type: String,
      required: true,
    },
    content: {
      type: String,
      default: '',
    },
    resources: [String],
  },
  { _id: false },
);

const codeFileSchema = new Schema<CodeFile>(
  {
    path: {
      type: String,
      required: true,
    },
    content: {
      type: String,
      default: '',
    },
  },
  { _id: false },
);

const codeSchema = new Schema<ICode>(
  {
    title: {
      type: String,
      required: true,
    },
    HTML: codeMapSchema,
    CSS: codeMapSchema,
    JS: codeMapSchema,
    VUE: codeMapSchema,
    files: {
      type: [codeFileSchema],
      // 陣列預設為 []，舊格式的文件不該因此多出空的 files
      default: undefined,
    },
    schemaVersion: Number,
    codeTemplate: {
      type: String,
      required: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      index: true,
      required: true,
    },
  },
  { timestamps: true },
);

const Code = model<ICode>('Code', codeSchema);

export { Code };
