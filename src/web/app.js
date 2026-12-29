import { startStudio } from './studio.js';

startStudio({
  chat(messages, attachments) {
    return fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages, attachments }),
    });
  },
  async attachment(file) {
    const body = new FormData();
    body.append('file', file);
    const response = await fetch('/api/upload', { method: 'POST', body });
    const data = await response.json();
    if (!response.ok || data.error) throw new Error(data.error || '添加文件失败，请重试');
    return { path: data.path, extractedText: data.extractedText };
  },
  async history() {
    const response = await fetch('/api/history');
    if (!response.ok) throw new Error();
    const { history } = await response.json();
    return history.map(item => ({
      title: item.title,
      info: new Date(item.timestamp).toLocaleString('zh-CN'),
      url: item.outputUrl,
    }));
  },
});
