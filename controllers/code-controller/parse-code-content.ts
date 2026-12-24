import { FILE_TREE_SCHEMA_VERSION } from '../../config/code';
import type { CodeFile, CodeModel, ICode } from '../../types/code';
import { validateFiles } from './validate-files';

export const LEGACY_MODELS = ['HTML', 'CSS', 'JS', 'VUE'] as const satisfies readonly CodeModel[];

type CodeFields = Partial<Pick<ICode, 'title' | 'codeTemplate'>>;

/** 請求中允許寫入的欄位；`userId` 等其他欄位一律不採用 */
export type ParsedCodeContent =
  | { format: 'fileTree'; data: CodeFields & Required<Pick<ICode, 'schemaVersion' | 'files'>> }
  | { format: 'legacy'; data: CodeFields & Required<Pick<ICode, CodeModel>> };

export type ParseCodeContentResult = ({ ok: true } & ParsedCodeContent) | { ok: false; message: string };

function parseJsonObject(raw: unknown): Record<string, unknown> | null {
  if (typeof raw !== 'string') return null;

  try {
    const value: unknown = JSON.parse(raw);
    const isObject = typeof value === 'object' && value !== null && !Array.isArray(value);

    return isObject ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** 只留下有值的共用欄位，避免更新時把沒帶的欄位寫成 undefined */
function pickCodeFields({ title, codeTemplate }: Record<string, unknown>): CodeFields {
  return {
    ...(title !== undefined && { title: title as ICode['title'] }),
    ...(codeTemplate !== undefined && { codeTemplate: codeTemplate as ICode['codeTemplate'] }),
  };
}

/**
 * 解析並驗證請求的 `codeContent`（JSON 字串）。
 * 有 `schemaVersion` 的是檔案樹格式，沒有的是舊的四格格式。
 */
export function parseCodeContent(raw: unknown): ParseCodeContentResult {
  const content = parseJsonObject(raw);

  if (!content) return { ok: false, message: 'Invalid code content' };

  const { schemaVersion } = content;
  const fields = pickCodeFields(content);

  if (schemaVersion === undefined) {
    const { HTML, CSS, JS, VUE } = content as Partial<Pick<ICode, CodeModel>>;

    if (!HTML || !CSS || !JS || !VUE) return { ok: false, message: 'HTML, CSS, JS and VUE are required' };

    return { ok: true, format: 'legacy', data: { ...fields, HTML, CSS, JS, VUE } };
  }

  if (schemaVersion !== FILE_TREE_SCHEMA_VERSION) {
    return { ok: false, message: `unsupported schemaVersion: ${JSON.stringify(schemaVersion)}` };
  }

  const message = validateFiles(content.files);

  if (message) return { ok: false, message };

  // 只取 path 與 content，項目上多帶的屬性不寫入
  const files = (content.files as CodeFile[]).map(file => ({ path: file.path, content: file.content }));

  return { ok: true, format: 'fileTree', data: { ...fields, schemaVersion, files } };
}
