import test from 'node:test';
import assert from 'node:assert/strict';
import { readEvents } from '../public/studio.js';

test('handles fragmented event names, UTF-8, CRLF and a final unterminated event', async () => {
  const source = 'event: text\r\ndata: {"content":"键角"}\r\n\r\nevent: done\ndata: {}';
  const response = new Response(new ReadableStream({
    start(controller) {
      for (const byte of new TextEncoder().encode(source)) controller.enqueue(Uint8Array.of(byte));
      controller.close();
    },
  }));
  const events = [];
  await readEvents(response, (...event) => events.push(event));
  assert.deepEqual(events, [['text', { content: '键角' }], ['done', {}]]);
});

test('does not lose a tool result or server error between text chunks', async () => {
  const received = [];
  const response = new Response('event: tool_result\ndata: {"tool":"generate",\ndata: "result":{"success":true}}\n\nevent: error\ndata: {"message":"发布失败"}\n\n');
  await readEvents(response, (event, data) => received.push([event, data]));
  assert.equal(received[0][1].result.success, true);
  assert.deepEqual(received[1], ['error', { message: '发布失败' }]);
});

test('reports HTTP errors and malformed data', async () => {
  await assert.rejects(readEvents(new Response(null, { status: 503 }), () => {}), /503/);
  await assert.rejects(readEvents(new Response('event: text\ndata: {'), () => {}), SyntaxError);
});
