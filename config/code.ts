/** 檔案樹格式的 schemaVersion；沒有這個欄位的文件是舊的四格格式 */
export const FILE_TREE_SCHEMA_VERSION = 2;

/** 單一專案的檔案數上限 */
export const MAX_FILE_COUNT = 200;

/** 單檔內容上限（UTF-8 位元組） */
export const MAX_FILE_SIZE = 200 * 1024;

/** 檔案路徑的字元數上限 */
export const MAX_PATH_LENGTH = 255;
