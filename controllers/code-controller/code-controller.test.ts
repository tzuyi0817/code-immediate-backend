import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';

import { MAX_PROJECT_COUNT } from '../../config/code';
import { createApp } from '../../create-app';
import { Code } from '../../models/code';
import { createTestUser, useTestDatabase } from '../../tests/helpers';

const app = createApp();

function createLegacyProject(title = 'legacy project') {
  return {
    title,
    HTML: { language: 'HTML', content: '<h1>hello</h1>', resources: [] },
    CSS: { language: 'CSS', content: 'h1 { color: red; }', resources: ['https://example.com/reset.css'] },
    JS: { language: 'JavaScript', content: 'console.log(1);', resources: [] },
    VUE: { language: 'Vue', content: '', resources: [] },
    codeTemplate: 'ES6',
  };
}

function createFileTreeProject(title = 'file tree project') {
  return {
    title,
    codeTemplate: 'Vue',
    schemaVersion: 2,
    files: [
      { path: 'index.html', content: '<div id="app"></div>' },
      { path: 'package.json', content: '{ "name": "demo" }' },
      { path: 'src/main.ts', content: "import App from './App.vue';" },
      { path: 'src/App.vue', content: '<template><h1>哈囉</h1></template>' },
    ],
  };
}

function postProject(authorization: string, project: object) {
  return request(app)
    .post('/api/code')
    .set('Authorization', authorization)
    .send({ codeContent: JSON.stringify(project) });
}

function putProject(authorization: string, id: string, project: object) {
  return request(app)
    .put(`/api/code/${id}`)
    .set('Authorization', authorization)
    .send({ codeContent: JSON.stringify(project) });
}

async function fetchProject(id: string) {
  const response = await request(app).get(`/api/code/${id}`);

  return response.body.resultMap.code;
}

describe('code api（四格格式）', () => {
  useTestDatabase();

  it('未帶 token 的寫入請求回 401', async () => {
    const response = await request(app)
      .post('/api/code')
      .send({ codeContent: JSON.stringify(createLegacyProject()) });

    expect(response.status).toBe(401);
  });

  it('存入後以 id 讀回，內容一致', async () => {
    const user = await createTestUser();
    const project = createLegacyProject();

    const created = await postProject(user.authorization, project);
    const { code } = created.body.resultMap;

    expect(created.status).toBe(200);
    expect(code.userId).toBe(user.id);

    // 讀取單筆不需要登入，分享連結靠這個行為
    const fetched = await request(app).get(`/api/code/${code._id}`);

    expect(fetched.body.resultMap.code).toMatchObject(project);
  });

  it('列表只回自己的專案，並附分頁資訊', async () => {
    const user = await createTestUser('owner');
    const other = await createTestUser('other');

    await postProject(user.authorization, createLegacyProject('mine'));
    await postProject(other.authorization, createLegacyProject('theirs'));

    const response = await request(app).get('/api/code').set('Authorization', user.authorization);
    const { codeList, totalPage, totalSize } = response.body.resultMap;

    expect(codeList).toHaveLength(1);
    expect(codeList[0]).toMatchObject({ ...createLegacyProject('mine'), id: expect.any(String) });
    expect({ totalPage, totalSize }).toEqual({ totalPage: 1, totalSize: 1 });
  });

  it('更新自己的專案後讀回新內容', async () => {
    const user = await createTestUser();
    const created = await postProject(user.authorization, createLegacyProject());
    const id = created.body.resultMap.code._id;
    const updated = { ...createLegacyProject('renamed'), JS: { language: 'JavaScript', content: 'console.log(2);' } };

    const response = await request(app)
      .put(`/api/code/${id}`)
      .set('Authorization', user.authorization)
      .send({ codeContent: JSON.stringify(updated) });
    const fetched = await request(app).get(`/api/code/${id}`);

    expect(response.status).toBe(200);
    expect(fetched.body.resultMap.code).toMatchObject({ title: 'renamed', JS: { content: 'console.log(2);' } });
  });

  it('更新別人的專案回 403 與權限訊息，內容不變', async () => {
    const owner = await createTestUser('owner');
    const other = await createTestUser('other');
    const created = await postProject(owner.authorization, createLegacyProject());
    const id = created.body.resultMap.code._id;

    const response = await request(app)
      .put(`/api/code/${id}`)
      .set('Authorization', other.authorization)
      .send({ codeContent: JSON.stringify(createLegacyProject('hijacked')) });
    const fetched = await request(app).get(`/api/code/${id}`);

    expect(response.status).toBe(403);
    expect(response.body).toEqual({
      status: 'error',
      code: 'PROJECT_FORBIDDEN',
      message: 'You do not have permission to update this code',
    });
    expect(fetched.body.resultMap.code.title).toBe('legacy project');
  });

  it('刪除自己的專案後讀不到', async () => {
    const user = await createTestUser();
    const created = await postProject(user.authorization, createLegacyProject());
    const id = created.body.resultMap.code._id;

    await request(app).delete(`/api/code/${id}`).set('Authorization', user.authorization);
    const fetched = await request(app).get(`/api/code/${id}`);

    expect(fetched.body.resultMap.code).toBeNull();
  });

  it('body 不是合法 JSON 時回 400，且不洩漏原始內容', async () => {
    const response = await request(app)
      .post('/api/code')
      .set('Content-Type', 'application/json')
      .send('{"codeContent": ');

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ status: 'error', message: 'Invalid request body' });
  });
});

describe('code api（檔案樹格式）', () => {
  useTestDatabase();

  it('存入多個檔案後讀回，內容一致且沒有四格', async () => {
    const user = await createTestUser();
    const project = createFileTreeProject();

    const created = await postProject(user.authorization, project);
    const code = await fetchProject(created.body.resultMap.code._id);

    expect(created.status).toBe(200);
    expect(code).toMatchObject(project);
    expect(code.files).toEqual(project.files);
    expect(code).not.toHaveProperty('HTML');
  });

  it.each([
    ['缺少 files', { files: undefined }, 'files is required'],
    ['路徑含 ..', { files: [{ path: '../a.ts', content: '' }] }, 'invalid file path: "../a.ts"'],
    [
      '路徑重複',
      {
        files: [
          { path: 'a.ts', content: '' },
          { path: 'a.ts', content: '' },
        ],
      },
      'duplicate file path: "a.ts"',
    ],
  ])('%s時回 400 與訊息，不建立專案', async (_name, override, message) => {
    const user = await createTestUser();

    const response = await postProject(user.authorization, { ...createFileTreeProject(), ...override });
    const list = await request(app).get('/api/code').set('Authorization', user.authorization);

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ status: 'error', message });
    expect(list.body.resultMap.totalSize).toBe(0);
  });

  it('不支援的 schemaVersion 回 400', async () => {
    const user = await createTestUser();

    const response = await postProject(user.authorization, { ...createFileTreeProject(), schemaVersion: 3 });

    expect(response.status).toBe(400);
    expect(response.body.message).toBe('unsupported schemaVersion: 3');
  });

  it.each(['not json', '[]', 'null', '"text"'])('codeContent 為 %s 時回 400', async codeContent => {
    const user = await createTestUser();

    const response = await request(app)
      .post('/api/code')
      .set('Authorization', user.authorization)
      .send({ codeContent });

    expect(response.status).toBe(400);
    expect(response.body.message).toBe('Invalid code content');
  });

  it('更新檔案後讀回新內容', async () => {
    const user = await createTestUser();
    const created = await postProject(user.authorization, createFileTreeProject());
    const id = created.body.resultMap.code._id;
    const files = [{ path: 'src/index.ts', content: 'export {};' }];

    const response = await putProject(user.authorization, id, { ...createFileTreeProject('renamed'), files });
    const code = await fetchProject(id);

    expect(response.status).toBe(200);
    expect(code.title).toBe('renamed');
    expect(code.files).toEqual(files);
  });

  it('更新時 files 不合法回 400，內容不變', async () => {
    const user = await createTestUser();
    const project = createFileTreeProject();
    const created = await postProject(user.authorization, project);
    const id = created.body.resultMap.code._id;

    const response = await putProject(user.authorization, id, {
      ...project,
      files: [{ path: '/etc/passwd', content: '' }],
    });
    const code = await fetchProject(id);

    expect(response.status).toBe(400);
    expect(code.files).toEqual(project.files);
  });

  it('舊格式專案以新格式存檔後，四格被移除', async () => {
    const user = await createTestUser();
    const created = await postProject(user.authorization, createLegacyProject());
    const id = created.body.resultMap.code._id;
    const project = createFileTreeProject();

    const response = await putProject(user.authorization, id, project);
    const code = await fetchProject(id);

    expect(response.status).toBe(200);
    expect(code).toMatchObject(project);
    expect(code).not.toHaveProperty('HTML');
    expect(code).not.toHaveProperty('CSS');
    expect(code).not.toHaveProperty('JS');
    expect(code).not.toHaveProperty('VUE');
  });

  it('以舊格式覆寫新格式專案回 409，內容不變', async () => {
    const user = await createTestUser();
    const project = createFileTreeProject();
    const created = await postProject(user.authorization, project);
    const id = created.body.resultMap.code._id;

    const response = await putProject(user.authorization, id, createLegacyProject());
    const code = await fetchProject(id);

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      status: 'error',
      code: 'PROJECT_FORMAT_OUTDATED',
      message: 'This project was saved in a newer format. Please reload the page.',
    });
    expect(code.files).toEqual(project.files);
    expect(code).not.toHaveProperty('HTML');
  });
});

describe('code api（寫入保護）', () => {
  useTestDatabase();

  it('更新不存在的專案回 404，不會新增', async () => {
    const user = await createTestUser();

    const response = await putProject(user.authorization, '507f1f77bcf86cd799439011', createFileTreeProject());
    const list = await request(app).get('/api/code').set('Authorization', user.authorization);

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ status: 'error', code: 'PROJECT_NOT_FOUND', message: 'Project not found' });
    expect(list.body.resultMap.totalSize).toBe(0);
  });

  it('請求裡的 userId 不會改變專案的擁有者', async () => {
    const owner = await createTestUser('owner');
    const other = await createTestUser('other');
    const created = await postProject(owner.authorization, { ...createFileTreeProject(), userId: other.id });
    const id = created.body.resultMap.code._id;

    await putProject(owner.authorization, id, { ...createFileTreeProject(), userId: other.id });
    const code = await fetchProject(id);

    expect(code.userId).toBe(owner.id);
  });

  it.each([
    ['檔案樹格式的 title 為空字串', createFileTreeProject(), { title: '' }],
    ['檔案樹格式的 title 為 null', createFileTreeProject(), { title: null }],
    ['檔案樹格式的 codeTemplate 為空字串', createFileTreeProject(), { codeTemplate: '' }],
    ['四格格式的 title 為空字串', createLegacyProject(), { title: '' }],
    ['四格格式的 HTML 缺少 language', createLegacyProject(), { HTML: {} }],
  ])('更新時%s，回 400 且內容不變', async (_name, project, override) => {
    const user = await createTestUser();
    const created = await postProject(user.authorization, project);
    const id = created.body.resultMap.code._id;

    const response = await putProject(user.authorization, id, { ...project, ...override });
    const code = await fetchProject(id);

    expect(response.status).toBe(400);
    expect(code).toMatchObject(project);
  });

  it('舊格式缺少四格時回 400', async () => {
    const user = await createTestUser();
    const project = { ...createLegacyProject(), VUE: undefined };

    const response = await postProject(user.authorization, project);

    expect(response.status).toBe(400);
    expect(response.body.message).toBe('HTML, CSS, JS and VUE are required');
  });
});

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
