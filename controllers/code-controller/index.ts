import type { Request, Response } from 'express';
import { Code } from '../../models/code';
import { DUPLICATE_KEY_CODE } from '../../config/error';

const codeController = {
  async getCodeList(req: Request, res: Response) {
    const { page = 1 } = req.query;
    const limit = 6;
    const skip = limit * (+page - 1);

    try {
      const codeList = await Code.find({ userId: req.user?.id }, null, { skip, limit });
      const data = codeList.map(({ _id, HTML, CSS, JS, VUE, codeTemplate, title }) => {
        return { id: _id, title, HTML, CSS, JS, VUE, codeTemplate };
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
    try {
      const codeContent = JSON.parse(req.body.codeContent);
      const code = await new Code({ ...codeContent, userId: req.user?.id }).save();

      return res.json({ status: 'success', message: 'saved successfully', resultMap: { code } });
    } catch (error) {
      return res.status(400).json({ status: 'error', message: (error as Error).message });
    }
  },
  async updateCode(req: Request, res: Response) {
    try {
      const code = JSON.parse(req.body.codeContent);

      await Code.findOneAndUpdate({ _id: req.params.id, userId: req.user?.id }, code, { upsert: true });

      return res.json({ status: 'success', message: 'updated successfully' });
    } catch (error) {
      // upsert 找不到自己的資料時會改為新增，id 屬於其他使用者就會撞鍵
      const isDuplicateKey = (error as { code?: number }).code === DUPLICATE_KEY_CODE;
      const message = isDuplicateKey ? 'You do not have permission to update this code' : (error as Error).message;

      return res.status(400).json({ status: 'error', message });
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
