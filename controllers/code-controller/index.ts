import type { Request, Response } from 'express';
import { MAX_PROJECT_COUNT } from '../../config/code';
import { Code } from '../../models/code';
import { LEGACY_MODELS, parseCodeContent } from './parse-code-content';

const UNSET_LEGACY_MODELS = Object.fromEntries(LEGACY_MODELS.map(model => [model, 1] as const));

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

    try {
      const owned = { _id: req.params.id, userId: req.user?.id };
      // 以新格式存檔時移除四格；舊格式只能更新舊格式的專案，避免舊前端把檔案樹專案寫成兩種格式並存
      const code =
        parsed.format === 'fileTree'
          ? await Code.findOneAndUpdate(owned, { $set: parsed.data, $unset: UNSET_LEGACY_MODELS })
          : await Code.findOneAndUpdate({ ...owned, schemaVersion: { $exists: false } }, { $set: parsed.data });

      if (!code) return res.status(404).json({ status: 'error', message: 'Project not found' });

      return res.json({ status: 'success', message: 'updated successfully' });
    } catch (error) {
      return res.status(400).json({ status: 'error', message: (error as Error).message });
    }
  },
  async deleteCode(req: Request, res: Response) {
    try {
      await Code.findOneAndDelete({ _id: req.params.id, userId: req.user?.id });

      return res.json({ status: 'success', message: 'deleted successfully' });
    } catch (error) {
      return res.status(400).json({ status: 'error', message: (error as Error).message });
    }
  },
};

export { codeController };
