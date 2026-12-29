import { setupMolecule } from './molecule.js';

const get = id => document.getElementById(id);
const toolNames = {
  parseInput: '正在分析需求', parse_input: '正在分析需求',
  clarify: '正在整理问题', generate: '正在生成模型', deploy: '正在发布教学网页',
};

function webUrl(value) {
  if (!value) return null;
  try {
    const url = new URL(value, location.origin);
    if (url.protocol === 'https:' || url.protocol === 'http:') return url.href;
  } catch { /* Leave a malformed result as plain text. */ }
  return null;
}

// A UTF-8 character, an event line or a full event may straddle response chunks.
export async function readEvents(response, handle) {
  if (!response.ok || !response.body) throw new Error('请求失败（' + response.status + '），请重试');
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let pending = '';
  let event = '';
  let data = [];
  try {
    while (true) {
      const { value, done } = await reader.read();
      pending += done ? '\n\n' : value;
      const lines = pending.split(/\r?\n/);
      pending = lines.pop();
      for (const line of lines) {
        if (line.startsWith('event:')) event = line.slice(6).trim();
        if (line.startsWith('data:')) data.push(line.slice(5).trimStart());
        if (!line) {
          if (data.length) handle(event, JSON.parse(data.join('\n')));
          event = '';
          data = [];
        }
      }
      if (done) break;
    }
  } catch (error) {
    await reader.cancel().catch(() => {});
    throw error;
  } finally {
    reader.releaseLock();
  }
}

function setPanel(panel) {
  get('studio').dataset.panel = panel;
  for (const name of ['model', 'chat']) {
    get('show-' + name).setAttribute('aria-pressed', String(panel === name));
  }
}

function status(text, kind = '') {
  get('status').textContent = text;
  get('status').dataset.kind = kind;
}

function message(role, text) {
  const article = document.createElement('article');
  article.className = role;
  article.textContent = text;
  get('messages').append(article);
  scrollChat();
  return article;
}

function scrollChat() {
  const log = get('messages');
  log.scrollTop = log.scrollHeight;
}

function showPreview(result) {
  const url = webUrl(result.previewUrl);
  if (!url && !result.htmlContent) throw new Error('未收到模型预览，请重试');
  const frame = get('preview-frame');
  frame.removeAttribute('srcdoc');
  if (url) frame.src = url;
  else frame.srcdoc = result.htmlContent;
  get('preview-link').hidden = !url;
  if (url) get('preview-link').href = url;
  get('specimen').hidden = true;
  get('preview').hidden = false;
  get('deploy-result').hidden = true;
  get('result-title').textContent = '生成预览';
  setPanel('model');
}

function share(value) {
  const url = webUrl(value);
  if (!url) return;
  get('deploy-url').href = url;
  get('deploy-url').textContent = url;
  get('deploy-result').hidden = false;
}

function historyRow(item) {
  const url = webUrl(item.url);
  const row = document.createElement(url ? 'a' : 'p');
  if (url) {
    row.href = url;
    row.target = '_blank';
    row.rel = 'noopener noreferrer';
  }
  row.textContent = item.title;
  const details = document.createElement('small');
  details.textContent = item.info;
  row.append(details);
  return row;
}

export function startStudio(service) {
  const input = get('input');
  const picker = get('file-input');
  const history = get('history-modal');
  const log = get('messages');
  const messages = [];
  const files = [];
  let busy = false;

  function updateInput() {
    input.style.height = 'auto';
    // A hidden mobile panel reports a zero scrollHeight. Preserve the native rows.
    if (input.scrollHeight) input.style.height = input.scrollHeight + 'px';
    get('btn-send').disabled = busy || !input.value.trim();
  }
  function fillPrompt(text) {
    input.value = text;
    updateInput();
    input.focus();
  }
  function lock(active) {
    busy = active;
    get('btn-upload').disabled = active;
    updateInput();
  }
  function renderFiles() {
    get('attachments').replaceChildren(...files.map((file, index) => {
      const chip = document.createElement('div');
      chip.className = 'file';
      const label = document.createElement('span');
      label.textContent = file.name;
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.setAttribute('aria-label', '移除 ' + file.name);
      remove.textContent = '×';
      remove.onclick = () => {
        files.splice(index, 1);
        renderFiles();
        input.focus();
      };
      chip.append(label, remove);
      return chip;
    }));
  }

  setupMolecule(fillPrompt);
  for (const example of document.querySelectorAll('[data-prompt]')) {
    example.onclick = () => fillPrompt(example.dataset.prompt);
  }
  get('show-chat').onclick = () => { setPanel('chat'); updateInput(); scrollChat(); };
  get('show-model').onclick = () => setPanel('model');
  get('btn-upload').onclick = () => picker.click();
  picker.onchange = async () => {
    lock(true);
    status('正在添加文件', 'busy');
    const failures = [];
    for (const file of Array.from(picker.files)) {
      try {
        const data = await service.attachment(file);
        files.push({ name: file.name, type: file.type.startsWith('image/') ? 'image' : 'file', ...data });
      } catch {
        failures.push(file.name);
      }
    }
    renderFiles();
    picker.value = '';
    lock(false);
    if (failures.length) status('添加失败，请检查格式后重试（' + failures.join('、') + '）', 'error');
    else status('就绪');
  };
  input.oninput = updateInput;
  input.onkeydown = e => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229) {
      e.preventDefault();
      get('composer').requestSubmit();
    }
  };

  get('composer').onsubmit = async e => {
    e.preventDefault();
    const text = input.value.trim();
    if (busy || !text) return;
    const attached = files.splice(0);
    renderFiles();
    input.value = '';
    input.blur();
    get('welcome').hidden = true;
    log.hidden = false;
    get('studio').classList.add('session');
    setPanel('chat');
    lock(true);
    message('user', [text, ...attached.map(file => file.name)].join('\n'));
    const reply = message('assistant', '');
    status('正在思考', 'busy');
    const request = { role: 'user', content: text };
    let done = false;
    let previewed = false;
    let error = '';
    let publishError = '';
    try {
      const response = await service.chat([...messages, request], attached.map(({ name, ...data }) => data));
      await readEvents(response, (event, data) => {
        if (event === 'text') {
          reply.append(data.content);
          scrollChat();
        } else if (event === 'tool_call') {
          status(toolNames[data.tool] || '正在处理', 'busy');
        } else if (event === 'tool_result') {
          const result = data.result;
          if (data.tool === 'deploy' && result?.success === false) {
            publishError = result.error || '发布失败，请重试';
          } else if (result?.success === false) {
            error = result.error || '操作失败，请重试';
          } else if (result?.success && data.tool === 'generate') {
            showPreview(result);
            previewed = true;
          } else if (result?.success && data.tool === 'deploy') {
            publishError = '';
            share(result.url);
          }
        } else if (event === 'error') {
          error = data.message || '请求失败，请重试';
        } else if (event === 'done') {
          done = true;
          if (data.url) {
            publishError = '';
            share(data.url);
          }
          if (data.title && previewed) get('result-title').textContent = data.title;
        }
      });
      if (error) throw new Error(error);
      if (!done) throw new Error('连接已中断，请重试');
      if (publishError && !previewed) throw new Error(publishError);
      if (!reply.textContent) reply.textContent = previewed ? '模型已生成，可以查看预览。' : '没有收到文字回复，请补充建模需求。';
      // Keep a completed model turn in context, without the publication warning.
      messages.push(request, { role: 'assistant', content: reply.textContent });
      if (publishError) throw new Error(publishError);
      status('就绪');
    } catch (err) {
      const warning = document.createElement('p');
      warning.className = 'error';
      warning.textContent = err.message;
      reply.append(warning);
      status(previewed ? '预览已保留，请检查发布结果' : '未完成，请重试', 'error');
      if (!previewed) {
        if (!input.value) input.value = text;
        files.push(...attached);
        renderFiles();
      }
    } finally {
      lock(false);
      scrollChat();
    }
  };

  get('btn-fullscreen').hidden = !document.fullscreenEnabled;
  get('btn-fullscreen').onclick = async () => {
    try { await get('preview-frame').requestFullscreen(); }
    catch { status('无法全屏，请在新窗口打开', 'error'); }
  };
  get('btn-copy-url').onclick = async e => {
    const button = e.currentTarget;
    try {
      await navigator.clipboard.writeText(get('deploy-url').href);
      button.textContent = '已复制';
    } catch {
      const selection = window.getSelection();
      selection.selectAllChildren(get('deploy-url'));
      button.textContent = '请手动复制';
    }
    setTimeout(() => { button.textContent = '复制链接'; }, 2200);
  };
  get('btn-history').onclick = async () => {
    history.showModal();
    const list = get('history-list');
    list.textContent = '正在读取…';
    try {
      const rows = await service.history();
      list.replaceChildren(...rows.map(historyRow));
      if (rows.length) return;
      list.textContent = '暂无记录，发送一条建模需求后再来查看。';
    } catch {
      list.textContent = '暂时无法读取，请检查网络后重新打开。';
    }
  };
  get('btn-close-history').onclick = () => history.close();
  history.onclick = e => {
    const rect = history.getBoundingClientRect();
    if (e.target === history && (e.clientX < rect.left || e.clientX > rect.right ||
      e.clientY < rect.top || e.clientY > rect.bottom)) history.close();
  };
  updateInput();
}
