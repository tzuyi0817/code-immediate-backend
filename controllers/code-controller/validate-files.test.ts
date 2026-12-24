import { describe, expect, it } from 'vitest';

import { MAX_FILE_COUNT, MAX_FILE_SIZE, MAX_PATH_LENGTH } from '../../config/code';
import { validateFiles } from './validate-files';

const file = (path: string, content = '') => ({ path, content });

describe('validateFiles', () => {
  it('合法的檔案清單回傳 null', () => {
    const files = [file('index.html', '<div></div>'), file('src/main.ts'), file('src/components/App.vue')];

    expect(validateFiles(files)).toBeNull();
  });

  it.each([undefined, null, 'index.html', {}, []])('files 為 %j 時視為未提供', files => {
    expect(validateFiles(files)).toBe('files is required');
  });

  it.each([
    ['不是物件', 'index.html'],
    ['缺少 content', { path: 'index.html' }],
    ['path 不是字串', { path: 1, content: '' }],
    ['content 不是字串', { path: 'index.html', content: 1 }],
  ])('項目%s時回報格式錯誤', (_name, item) => {
    expect(validateFiles([item])).toBe('each file must have a string path and content');
  });

  it.each([
    ['絕對路徑', '/etc/passwd'],
    ['Windows 磁碟路徑', 'C:/Users/a.ts'],
    ['含 ..', 'src/../../secret.ts'],
    ['只有 ..', '..'],
    ['含 . 區段', './src/main.ts'],
    ['含反斜線', String.raw`src\main.ts`],
    ['含空區段', 'src//main.ts'],
    ['以斜線結尾', 'src/'],
    ['空字串', ''],
    ['含 null 字元', 'src/\0main.ts'],
  ])('拒絕%s', (_name, path) => {
    expect(validateFiles([file(path)])).toBe(`invalid file path: ${JSON.stringify(path)}`);
  });

  it('檔名裡的連續句點不算 ..', () => {
    expect(validateFiles([file('src/a..b.ts'), file('.gitignore'), file('.vscode/settings.json')])).toBeNull();
  });

  it('path 超過長度上限時拒絕', () => {
    expect(validateFiles([file('a'.repeat(MAX_PATH_LENGTH))])).toBeNull();
    expect(validateFiles([file('a'.repeat(MAX_PATH_LENGTH + 1))])).toBe(
      `file path exceeds ${MAX_PATH_LENGTH} characters`,
    );
  });

  it('path 重複時拒絕', () => {
    expect(validateFiles([file('src/main.ts'), file('index.html'), file('src/main.ts')])).toBe(
      'duplicate file path: "src/main.ts"',
    );
  });

  it('檔案數超過上限時拒絕', () => {
    const files = Array.from({ length: MAX_FILE_COUNT + 1 }, (_, index) => file(`src/${index}.ts`));

    expect(validateFiles(files.slice(0, MAX_FILE_COUNT))).toBeNull();
    expect(validateFiles(files)).toBe(`too many files (max ${MAX_FILE_COUNT})`);
  });

  it('單檔大小以 UTF-8 位元組計算，超過上限時拒絕', () => {
    // 一個中文字 3 bytes，字元數沒超過但位元組數超過
    const oversized = '字'.repeat(Math.floor(MAX_FILE_SIZE / 3) + 1);

    expect(validateFiles([file('a.txt', 'a'.repeat(MAX_FILE_SIZE))])).toBeNull();
    expect(validateFiles([file('a.txt', oversized)])).toBe('file "a.txt" exceeds the 200KB size limit');
  });
});
