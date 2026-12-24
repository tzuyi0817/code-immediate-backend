import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';

import { MAX_PROJECT_COUNT } from '../../config/code';
import { Code } from '../../models/code';
import {
  app,
  createFileTreeProject,
  createLegacyProject,
  fetchProject,
  postProject,
  putProject,
} from '../../tests/code-projects';
import { createTestUser, useTestDatabase } from '../../tests/helpers';

async function fillProjects(userId: string) {
  const projects = Array.from({ length: MAX_PROJECT_COUNT }, (_, index) => ({
    ...createFileTreeProject(`project ${index}`),
    userId,
  }));

  return Code.insertMany(projects);
}

describe('code api（容量上限）', () => {
  useTestDatabase();

  const KB = 1024;
  const createSizedProject = (fileCount: number) => ({
    ...createFileTreeProject(),
    files: Array.from({ length: fileCount }, (_, index) => ({
      path: `src/${index}.txt`,
      content: 'a'.repeat(190 * KB),
    })),
  });

  it('接受超過 100KB、未達 1MB 的專案', async () => {
    const user = await createTestUser();
    const project = createSizedProject(5);

    const created = await postProject(user.authorization, project);
    const code = await fetchProject(created.body.resultMap.code._id);

    expect(created.status).toBe(200);
    expect(code.files).toEqual(project.files);
  });

  it('表單編碼的 body 適用同樣的 1MB 上限', async () => {
    const user = await createTestUser();
    const sendForm = (fileCount: number) =>
      request(app)
        .post('/api/code')
        .set('Authorization', user.authorization)
        .type('form')
        .send({ codeContent: JSON.stringify(createSizedProject(fileCount)) });

    const accepted = await sendForm(5);
    const rejected = await sendForm(6);

    expect(accepted.status).toBe(200);
    expect(rejected.status).toBe(413);
  });

  it('body 超過 1MB 時回 413 與明確訊息', async () => {
    const user = await createTestUser();

    const response = await postProject(user.authorization, createSizedProject(6));

    expect(response.status).toBe(413);
    expect(response.body).toEqual({
      status: 'error',
      code: 'PAYLOAD_TOO_LARGE',
      message: 'Request body exceeds the 1MB limit.',
    });
    // 少了這個標頭，瀏覽器會擋下回應，跨來源的前端讀不到上面的訊息
    expect(response.headers['access-control-allow-origin']).toBe('*');
  });

  it('已達專案數上限時拒絕新增，並附上錯誤代碼', async () => {
    const user = await createTestUser();

    await fillProjects(user.id);

    const response = await postProject(user.authorization, createFileTreeProject());
    const list = await request(app).get('/api/code').set('Authorization', user.authorization);

    expect(response.status).toBe(403);
    expect(response.body).toEqual({
      status: 'error',
      code: 'PROJECT_LIMIT_EXCEEDED',
      message: 'Project limit reached (50). Please delete projects you no longer use.',
    });
    expect(list.body.resultMap.totalSize).toBe(MAX_PROJECT_COUNT);
  });

  it('上限以使用者各自計算', async () => {
    const full = await createTestUser('full');
    const other = await createTestUser('other');

    await fillProjects(full.id);

    const response = await postProject(other.authorization, createFileTreeProject());

    expect(response.status).toBe(200);
  });

  it('已達上限時仍可更新既有專案，刪除一筆後可再新增', async () => {
    const user = await createTestUser();
    const [first] = await fillProjects(user.id);

    const updated = await putProject(user.authorization, first.id, createFileTreeProject('renamed'));

    await request(app).delete(`/api/code/${first.id}`).set('Authorization', user.authorization);
    const created = await postProject(user.authorization, createFileTreeProject());

    expect(updated.status).toBe(200);
    expect(created.status).toBe(200);
  });
});

describe('code api（列表）', () => {
  useTestDatabase();

  it('檔案樹格式只回列表需要的欄位，不含 files', async () => {
    const user = await createTestUser();
    const created = await postProject(user.authorization, createFileTreeProject('tree'));

    const response = await request(app).get('/api/code').set('Authorization', user.authorization);

    expect(response.body.resultMap.codeList).toEqual([
      { id: created.body.resultMap.code._id, title: 'tree', codeTemplate: 'Vue', schemaVersion: 2 },
    ]);
  });

  it('兩種格式混在同一頁時各自回對應的欄位', async () => {
    const user = await createTestUser();
    const legacy = createLegacyProject('legacy');

    await postProject(user.authorization, legacy);
    await postProject(user.authorization, createFileTreeProject('tree'));

    const response = await request(app).get('/api/code').set('Authorization', user.authorization);
    const [first, second] = response.body.resultMap.codeList;

    expect(first).toEqual({ ...legacy, id: expect.any(String) });
    expect(second).toEqual({ id: expect.any(String), title: 'tree', codeTemplate: 'Vue', schemaVersion: 2 });
  });

  it('查詢時不從資料庫取出 files', async () => {
    const user = await createTestUser();
    const find = vi.spyOn(Code, 'find');

    await postProject(user.authorization, createFileTreeProject());
    await request(app).get('/api/code').set('Authorization', user.authorization);

    expect(find.mock.calls[0][1]).toBe('-files');
    find.mockRestore();
  });
});
