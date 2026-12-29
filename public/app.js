import { startStudio } from './studio.js';

// The static Makers entry uses a persisted conversation instead of Hono's message array.
let conversationId = 'cid-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
try {
  conversationId = localStorage.getItem('chemscene-cid') || conversationId;
  localStorage.setItem('chemscene-cid', conversationId);
} catch {
  // Storage may be disabled. Keep the ID for this tab.
}

function post(route, payload = {}) {
  return fetch(route, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'makers-conversation-id': conversationId },
    body: JSON.stringify({ conversation_id: conversationId, ...payload }),
  });
}

startStudio({
  chat(messages, attachments) {
    return post('/chat', { message: messages.at(-1).content, attachments });
  },
  async attachment(file) {
    const text = file.type.startsWith('text/') || /\.(txt|md|json|csv)$/i.test(file.name)
      ? await file.text() : '[' + file.name + '，请在对话中描述文件内容]';
    return { extractedText: text.slice(0, 8000) };
  },
  async history() {
    const response = await post('/history');
    if (!response.ok) throw new Error();
    const { messages } = await response.json();
    return messages.map(item => ({ title: item.role === 'user' ? '我' : 'ChemScene', info: item.content }));
  },
});
