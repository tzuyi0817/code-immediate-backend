import { MAX_FILE_COUNT, MAX_FILE_SIZE, MAX_PATH_LENGTH } from '../../config/code';
import type { CodeFile } from '../../types/code';

const INVALID_SEGMENTS = new Set(['', '.', '..']);

function isCodeFile(value: unknown): value is CodeFile {
  if (typeof value !== 'object' || value === null) return false;

  const { path, content } = value as Record<string, unknown>;

  return typeof path === 'string' && typeof content === 'string';
}

/**
 * 路徑必須是以 `/` 分隔的相對路徑。
 * 空區段涵蓋了開頭的 `/`（絕對路徑）、結尾的 `/` 與連續的 `//`。
 */
function isValidPath(path: string) {
  if (path.includes('\\') || path.includes('\0')) return false;
  // Windows 磁碟代號，例如 C:/Users
  if (/^[a-z]:/i.test(path)) return false;

  return path.split('/').every(segment => !INVALID_SEGMENTS.has(segment));
}

/**
 * 驗證檔案樹格式的 `files`。
 * @returns 第一個違反規則的英文訊息；全部合法時回傳 `null`
 */
export function validateFiles(files: unknown): string | null {
  if (!Array.isArray(files) || files.length === 0) return 'files is required';

  if (files.length > MAX_FILE_COUNT) return `too many files (max ${MAX_FILE_COUNT})`;

  const seenPaths = new Set<string>();

  for (const file of files) {
    if (!isCodeFile(file)) return 'each file must have a string path and content';

    const { path, content } = file;
    const quotedPath = JSON.stringify(path);

    if (path.length > MAX_PATH_LENGTH) return `file path exceeds ${MAX_PATH_LENGTH} characters`;

    if (!isValidPath(path)) return `invalid file path: ${quotedPath}`;

    if (seenPaths.has(path)) return `duplicate file path: ${quotedPath}`;

    if (Buffer.byteLength(content, 'utf8') > MAX_FILE_SIZE) {
      return `file ${quotedPath} exceeds the ${MAX_FILE_SIZE / 1024}KB size limit`;
    }

    seenPaths.add(path);
  }

  return null;
}
