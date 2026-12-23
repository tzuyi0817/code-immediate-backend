/** MongoDB 唯一索引衝突（duplicate key）的錯誤碼 */
export const DUPLICATE_KEY_CODE = 11000;

export const ERROR_MAP = {
  [DUPLICATE_KEY_CODE]: 'account already exists',
};

export type ErrorKey = keyof typeof ERROR_MAP;
