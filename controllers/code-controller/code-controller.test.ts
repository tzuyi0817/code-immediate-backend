import request from 'supertest';
import { describe, expect, it } from 'vitest';

import { createApp } from '../../create-app';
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

  it('更新別人的專案回 404，內容不變', async () => {
    const owner = await createTestUser('owner');
    const other = await createTestUser('other');
    const created = await postProject(owner.authorization, createLegacyProject());
    const id = created.body.resultMap.code._id;

    const response = await request(app)
      .put(`/api/code/${id}`)
      .set('Authorization', other.authorization)
      .send({ codeContent: JSON.stringify(createLegacyProject('hijacked')) });
    const fetched = await request(app).get(`/api/code/${id}`);

    expect(response.status).toBe(404);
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

  it('不能以舊格式覆寫新格式專案', async () => {
    const user = await createTestUser();
    const project = createFileTreeProject();
    const created = await postProject(user.authorization, project);
    const id = created.body.resultMap.code._id;

    const response = await putProject(user.authorization, id, createLegacyProject());
    const code = await fetchProject(id);

    expect(response.status).toBe(404);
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
    expect(response.body).toEqual({ status: 'error', message: 'Project not found' });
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

  it('舊格式缺少四格時回 400', async () => {
    const user = await createTestUser();
    const project = { ...createLegacyProject(), VUE: undefined };

    const response = await postProject(user.authorization, project);

    expect(response.status).toBe(400);
    expect(response.body.message).toBe('HTML, CSS, JS and VUE are required');
  });
});
