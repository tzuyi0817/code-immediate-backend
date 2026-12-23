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

function postProject(authorization: string, project: object) {
  return request(app)
    .post('/api/code')
    .set('Authorization', authorization)
    .send({ codeContent: JSON.stringify(project) });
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

  it('更新別人的專案回 400，內容不變', async () => {
    const owner = await createTestUser('owner');
    const other = await createTestUser('other');
    const created = await postProject(owner.authorization, createLegacyProject());
    const id = created.body.resultMap.code._id;

    const response = await request(app)
      .put(`/api/code/${id}`)
      .set('Authorization', other.authorization)
      .send({ codeContent: JSON.stringify(createLegacyProject('hijacked')) });
    const fetched = await request(app).get(`/api/code/${id}`);

    expect(response.status).toBe(400);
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
