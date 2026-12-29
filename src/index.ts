// Hono 服务入口
import 'dotenv/config';
import { Hono } from 'hono';
import { serve } from '@hono/node-server';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

import chatApi from './api/chat.js';
import uploadApi from './api/upload.js';
import previewApi from './api/preview.js';
import historyApi from './api/history.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Dev and production share the static studio. Only the API adapter differs from Makers.
const webDir = path.join(__dirname, 'web');
const bundled = fs.existsSync(path.join(webDir, 'index.html'));
const indexDir = bundled ? webDir : path.join(__dirname, '..');
const assetDir = bundled ? webDir : path.join(indexDir, 'public');

const app = new Hono();

// API 路由
app.route('/api/chat', chatApi);
app.route('/api/upload', uploadApi);
app.route('/api/preview', previewApi);
app.route('/api/history', historyApi);

// 健康检查
app.get('/api/health', (c) => c.json({
  status: 'ok',
  time: new Date().toISOString(),
  deployMethod: process.env.EDGEONE_DEPLOY_METHOD || 'auto',
}));

// Serve only the named browser assets, never the project root.
for (const name of ['style.css', 'studio.js', 'molecule.js', 'app.js']) {
  const file = path.join(name === 'app.js' ? webDir : assetDir, name);
  const type = name.endsWith('.css') ? 'text/css' : 'text/javascript';
  app.get('/' + name, async (c) => c.body(await fs.promises.readFile(file), 200, {
    'Content-Type': type + '; charset=utf-8',
  }));
}
app.get('/', async (c) => c.html(await fs.promises.readFile(path.join(indexDir, 'index.html'), 'utf-8')));

// 404
app.notFound((c) => c.json({ error: 'Not Found' }, 404));

// 错误处理
app.onError((err, c) => {
  console.error('Unhandled error:', err);
  return c.json({ error: err.message || 'Internal Server Error' }, 500);
});

// Makers 平台会自动注入 PORT；本地默认 3000
const port = parseInt(process.env.PORT || '3000', 10);

serve({
  fetch: app.fetch,
  port,
});

console.log(`\n  ChemScene Agent 已启动`);
console.log(`  访问地址: http://localhost:${port}`);
console.log(`  环境: ${process.env.NODE_ENV || 'development'}`);
console.log(`  DeepSeek API: ${process.env.DEEPSEEK_API_KEY ? '已配置' : '未配置（请设置 DEEPSEEK_API_KEY）'}`);
console.log(`  部署方式: ${process.env.EDGEONE_DEPLOY_METHOD || 'auto（mcporter 免登录优先）'}`);
console.log(`  Web 资源目录: ${webDir}\n`);
