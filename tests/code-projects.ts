import request from 'supertest';

import { createApp } from '../create-app';

/** 供 code api 測試共用；不連線資料庫，由各測試檔呼叫 `useTestDatabase` */
export const app = createApp();

export function createLegacyProject(title = 'legacy project') {
  return {
    title,
    HTML: { language: 'HTML', content: '<h1>hello</h1>', resources: [] },
    CSS: { language: 'CSS', content: 'h1 { color: red; }', resources: ['https://example.com/reset.css'] },
    JS: { language: 'JavaScript', content: 'console.log(1);', resources: [] },
    VUE: { language: 'Vue', content: '', resources: [] },
    codeTemplate: 'ES6',
  };
}

export function createFileTreeProject(title = 'file tree project') {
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

export function postProject(authorization: string, project: object) {
  return request(app)
    .post('/api/code')
    .set('Authorization', authorization)
    .send({ codeContent: JSON.stringify(project) });
}

export function putProject(authorization: string, id: string, project: object) {
  return request(app)
    .put(`/api/code/${id}`)
    .set('Authorization', authorization)
    .send({ codeContent: JSON.stringify(project) });
}

export async function fetchProject(id: string) {
  const response = await request(app).get(`/api/code/${id}`);

  return response.body.resultMap.code;
}
