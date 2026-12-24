import { Types } from 'mongoose';
import { describe, expect, it } from 'vitest';

import { useTestDatabase } from '../../tests/helpers';
import { Code } from '.';

describe('Code model', () => {
  useTestDatabase();

  it('新格式只需要 files 與 schemaVersion，不需要四格', async () => {
    const files = [
      { path: 'index.html', content: '<div id="app"></div>' },
      { path: 'src/main.ts', content: "import './style.css';" },
    ];
    const { _id } = await Code.create({
      title: 'project',
      codeTemplate: 'SolidJs',
      schemaVersion: 2,
      files,
      userId: new Types.ObjectId(),
    });

    const saved = await Code.findById(_id).lean();

    expect(saved).toMatchObject({ schemaVersion: 2, files });
    expect(saved).not.toHaveProperty('HTML');
    // 子文件不產生 _id，讀回的內容才會與存入的一致
    expect(saved?.files?.[0]).toEqual(files[0]);
  });

  it('舊格式不會被補上 files 或 schemaVersion', async () => {
    const pane = { language: 'HTML', content: '', resources: [] };
    const { _id } = await Code.create({
      title: 'legacy',
      codeTemplate: 'ES6',
      HTML: pane,
      CSS: pane,
      JS: pane,
      VUE: pane,
      userId: new Types.ObjectId(),
    });

    const saved = await Code.findById(_id).lean();

    expect(saved).toMatchObject({ HTML: pane });
    expect(saved).not.toHaveProperty('files');
    expect(saved).not.toHaveProperty('schemaVersion');
  });

  it('多餘的欄位仍會被丟掉', async () => {
    // 多餘的欄位過不了型別檢查，先放進變數再傳入
    const payload = {
      title: 'project',
      codeTemplate: 'ES6' as const,
      schemaVersion: 2,
      files: [{ path: 'a.ts', content: '', mode: '755' }],
      unknown: true,
      userId: new Types.ObjectId(),
    };
    const { _id } = await Code.create(payload);

    const saved = await Code.findById(_id).lean();

    expect(saved).not.toHaveProperty('unknown');
    expect(saved?.files?.[0]).toEqual({ path: 'a.ts', content: '' });
  });
});
