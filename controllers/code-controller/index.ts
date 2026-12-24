import type { Request, Response } from 'express';
import { isObjectIdOrHexString } from 'mongoose';
import { MAX_PROJECT_COUNT } from '../../config/code';
import { Code } from '../../models/code';
import { LEGACY_MODELS, parseCodeContent } from './parse-code-content';

const UNSET_LEGACY_MODELS = Object.fromEntries(LEGACY_MODELS.map(model => [model, 1] as const));

const PROJECT_NOT_FOUND = { code: 'PROJECT_NOT_FOUND', message: 'Project not found' };

/**
 * 更新不到專案時查明原因，讓前端能分辨並顯示正確的訊息。
 * 任何人都能以 id 讀取專案，所以區分「不存在」與「沒有權限」不會多洩漏資訊。
 */
async function findUpdateFailure({ _id, userId }: { _id: Request['params'][string]; userId?: string }) {
  const project = await Code.findOne({ _id }, 'userId');

  if (!project) return { status: 404, ...PROJECT_NOT_FOUND };

  if (project.userId.toString() !== userId) {
    return { status: 403, code: 'PROJECT_FORBIDDEN', message: 'You do not have permission to update this code' };
  }

  // 自己的專案仍更新不到，只會是以舊格式寫入檔案樹專案
  return {
    status: 409,
    code: 'PROJECT_FORMAT_OUTDATED',
    message: 'This project was saved in a newer format. Please reload the page.',
  };
}

const codeController = {
  async getCodeList(req: Request, res: Response) {
    const { page = 1 } = req.query;
    const limit = 6;
    const skip = limit * (Number(page) - 1);

    try {
      // 列表不需要檔案內容，直接不從資料庫取出
      const codeList = await Code.find({ userId: req.user?.id }, '-files', { skip, limit });
      const data = codeList.map(({ _id, HTML, CSS, JS, VUE, codeTemplate, title, schemaVersion }) => {
        // 舊前端直接以列表裡的四格開啟專案，舊格式維持原本的回傳內容
        return schemaVersion === undefined
          ? { id: _id, title, HTML, CSS, JS, VUE, codeTemplate }
          : { id: _id, title, codeTemplate, schemaVersion };
      });
      const totalSize = await Code.countDocuments({ userId: req.user?.id });

      return res.json({
        status: 'success',
        message: 'success',
        resultMap: {
          codeList: data,
          page,
          totalPage: Math.ceil(totalSize / limit),
          totalSize,
        },
      });
    } catch (error) {
      return res.status(400).json({ status: 'error', message: (error as Error).message });
    }
  },
  async getCode(req: Request, res: Response) {
    // 格式錯誤的 id（例如不完整的分享連結）會讓 Mongoose 拋出內部訊息，先當成專案不存在處理
    if (!isObjectIdOrHexString(req.params.id)) {
      return res.status(404).json({ status: 'error', ...PROJECT_NOT_FOUND });
    }

    try {
      const code = await Code.findOne({ _id: req.params.id });

      return res.json({ status: 'success', message: 'success', resultMap: { code } });
    } catch (error) {
      return res.status(400).json({ status: 'error', message: (error as Error).message });
    }
  },
  async postCode(req: Request, res: Response) {
    const parsed = parseCodeContent(req.body.codeContent);

    if (!parsed.ok) {
      return res.status(400).json({ status: 'error', message: parsed.message });
    }

    try {
      const projectCount = await Code.countDocuments({ userId: req.user?.id });

      if (projectCount >= MAX_PROJECT_COUNT) {
        // 前端以 code 辨識這個錯誤並引導使用者開啟專案列表
        return res.status(403).json({
          status: 'error',
          code: 'PROJECT_LIMIT_EXCEEDED',
          message: `Project limit reached (${MAX_PROJECT_COUNT}). Please delete projects you no longer use.`,
        });
      }

      const code = await new Code({ ...parsed.data, userId: req.user?.id }).save();

      return res.json({ status: 'success', message: 'saved successfully', resultMap: { code } });
    } catch (error) {
      return res.status(400).json({ status: 'error', message: (error as Error).message });
    }
  },
  async updateCode(req: Request, res: Response) {
    const parsed = parseCodeContent(req.body.codeContent);

    if (!parsed.ok) return res.status(400).json({ status: 'error', message: parsed.message });

    if (!isObjectIdOrHexString(req.params.id)) {
      return res.status(404).json({ status: 'error', ...PROJECT_NOT_FOUND });
    }

    try {
      const owned = { _id: req.params.id, userId: req.user?.id };
      // 以新格式存檔時移除四格；舊格式只能更新舊格式的專案，避免舊前端把檔案樹專案寫成兩種格式並存
      const code =
        parsed.format === 'fileTree'
          ? await Code.findOneAndUpdate(
              owned,
              { $set: parsed.data, $unset: UNSET_LEGACY_MODELS },
              { runValidators: true },
            )
          : await Code.findOneAndUpdate(
              { ...owned, schemaVersion: { $exists: false } },
              { $set: parsed.data },
              { runValidators: true },
            );

      if (!code) {
        const { status, ...failure } = await findUpdateFailure(owned);

        return res.status(status).json({ status: 'error', ...failure });
      }

      return res.json({ status: 'success', message: 'updated successfully' });
    } catch (error) {
      return res.status(400).json({ status: 'error', message: (error as Error).message });
    }
  },
  async deleteCode(req: Request, res: Response) {
    if (!isObjectIdOrHexString(req.params.id)) {
      return res.status(404).json({ status: 'error', ...PROJECT_NOT_FOUND });
    }

    try {
      await Code.findOneAndDelete({ _id: req.params.id, userId: req.user?.id });

      return res.json({ status: 'success', message: 'deleted successfully' });
    } catch (error) {
      return res.status(400).json({ status: 'error', message: (error as Error).message });
    }
  },
};

export { codeController };
