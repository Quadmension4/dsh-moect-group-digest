import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { fetchRangeMessages, listConversations } from '../lib/moect-mcp.js';

const START = '2026-12-19T09:30:00+08:00';
const END = '2026-12-19T18:44:59+08:00';

class FakeChild extends EventEmitter {
  constructor(spawn, args) {
    super();
    this.exitCode = null;
    this.signalCode = null;
    this.stdout = new EventEmitter();
    this.stderr = new EventEmitter();
    this.stdout.setEncoding = () => {};
    this.stderr.setEncoding = () => {};
    const child = this;
    this.stdin = {
      writable: true,
      writes: [],
      write(line) {
        const message = JSON.parse(line);
        this.writes.push(message);
        if (message.method === 'initialize') {
          child.respond(message.id, {});
        } else if (message.method === 'tools/call') {
          spawn.handle(child, args, message.params, message.id);
        }
      },
      end() {
        child.exitCode = 0;
        queueMicrotask(() => child.emit('exit', 0, null));
      },
    };
  }

  respond(id, result) {
    queueMicrotask(() => {
      this.stdout.emit('data', `${JSON.stringify({ jsonrpc: '2.0', id, result })}\n`);
    });
  }

  respondTool(id, payload) {
    this.respond(id, { content: [{ type: 'text', text: JSON.stringify(payload) }] });
  }

  kill() {
    this.exitCode = 1;
    this.emit('exit', 1, null);
  }
}

function harness(handle) {
  const calls = [];
  const spawn = (exe, args, options) => {
    const child = new FakeChild(handler, args);
    calls.push({ exe, args: [...args], options });
    return child;
  };
  const handler = { handle };
  return { calls, spawn, handle };
}

test('fetchRangeMessages launches MoectMCP with exactly the one selected --session', async () => {
  const h = harness((child, args, params, id) => {
    child.respondTool(id, { session_id: 'selected@chatroom', messages: [], next_cursor: null });
  });
  await fetchRangeMessages({
    exe: 'MoectMCP.exe', cwd: 'C:\\Moect', sessionId: 'selected@chatroom', start: START, end: END,
    timeoutMs: 5000, spawnProcess: h.spawn,
  });
  assert.equal(h.calls.length, 1);
  assert.deepEqual(h.calls[0].args, ['--session', 'selected@chatroom']);
  assert.equal(h.calls[0].args.includes('--session'), true);
});

test('fetchRangeMessages refuses a missing session ID or bounds before spawning anything', async () => {
  const h = harness(() => { throw new Error('must not spawn'); });
  await assert.rejects(fetchRangeMessages({
    exe: 'MoectMCP.exe', cwd: 'C:\\Moect', sessionId: '', start: START, end: END, timeoutMs: 1000, spawnProcess: h.spawn,
  }), /未指定已授权的会话/);
  await assert.rejects(fetchRangeMessages({
    exe: 'MoectMCP.exe', cwd: 'C:\\Moect', sessionId: 'friend-1', start: START, timeoutMs: 1000, spawnProcess: h.spawn,
  }), /未指定有效的开始与结束时间/);
  assert.equal(h.calls.length, 0);
});

test('fetchRangeMessages reverses newest-first Moect pages and sends the exact bounds on every call', async () => {
  const pages = [
    { session_id: 'friend-1', messages: [{ time: '2026-12-19T10:01:00+08:00', sender: 'B', text: 'second' }], next_cursor: 'older-1' },
    { session_id: 'friend-1', messages: [{ time: '2026-12-19T10:00:00+08:00', sender: 'A', text: 'first' }], next_cursor: null },
  ];
  const seen = [];
  const h = harness((child, args, params, id) => {
    seen.push({ args: [...args], params: structuredClone(params.arguments) });
    child.respondTool(id, pages[seen.length - 1]);
  });
  const result = await fetchRangeMessages({
    exe: 'MoectMCP.exe', cwd: 'C:\\Moect', sessionId: 'friend-1', start: START, end: END,
    timeoutMs: 5000, spawnProcess: h.spawn,
  });
  assert.equal(result.pages, 2);
  assert.deepEqual(result.messages.map((item) => item.text), ['first', 'second']);
  assert.deepEqual(h.calls.map((call) => call.args), [['--session', 'friend-1']]);
  assert.equal(seen.length, 2);
  assert.equal(seen[0].params.session_id, 'friend-1');
  assert.equal(seen[0].params.start, START);
  assert.equal(seen[0].params.end, END);
  assert.equal(seen[0].params.cursor, undefined);
  assert.equal(seen[1].params.cursor, 'older-1');
  assert.equal(seen[1].params.start, START);
  assert.equal(seen[1].params.end, END);
});

test('fetchRangeMessages rejects a page that belongs to another conversation', async () => {
  const h = harness((child, args, params, id) => {
    child.respondTool(id, { session_id: 'someone-else', messages: [], next_cursor: null });
  });
  await assert.rejects(fetchRangeMessages({
    exe: 'MoectMCP.exe', cwd: 'C:\\Moect', sessionId: 'friend-1', start: START, end: END,
    timeoutMs: 5000, spawnProcess: h.spawn,
  }), /其他会话/);
});

test('listConversations is metadata-only and follows next_offset until done', async () => {
  const pages = [
    {
      conversations: [
        { session_id: 'group-1@chatroom', name: ' 测试群 ', category: 'group', last_message_at: '2026-12-19T10:00:00+08:00' },
        { session_id: 'friend-1', name: '好友', category: 'friend', last_message_at: null },
      ],
      next_offset: 2,
    },
    {
      conversations: [
        { session_id: 'official-1', name: '公众号', category: 'official', last_message_at: null },
        { session_id: 'group-1@chatroom', name: '重复项', category: 'group', last_message_at: null },
      ],
      next_offset: null,
    },
  ];
  const toolCalls = [];
  const writes = [];
  const h = harness((child, args, params, id) => {
    toolCalls.push(params.name);
    writes.push([...child.stdin.writes.map((message) => message.method)]);
    child.respondTool(id, pages[toolCalls.length - 1]);
  });
  const result = await listConversations({
    exe: 'MoectMCP.exe', cwd: 'C:\\Moect', timeoutMs: 5000, spawnProcess: h.spawn,
  });
  assert.deepEqual(toolCalls, ['list_conversations', 'list_conversations']);
  assert.equal(writes.flat().includes('tools/call'), true);
  assert.deepEqual(result.conversations, [
    { id: 'group-1@chatroom', name: '测试群', category: 'group', lastMessageAt: '2026-12-19T10:00:00+08:00' },
    { id: 'friend-1', name: '好友', category: 'friend', lastMessageAt: null },
    { id: 'official-1', name: '公众号', category: 'official', lastMessageAt: null },
  ]);
  // The owner-facing catalogue is deliberately unrestricted for metadata;
  // message reads are never made through this client.
  assert.deepEqual(h.calls[0].args, []);
});

test('listConversations can be scoped and rejects a conversation outside the allow-list', async () => {
  const h = harness((child, args, params, id) => {
    child.respondTool(id, {
      conversations: [{ session_id: 'unexpected', name: 'X', category: 'friend', last_message_at: null }],
      next_offset: null,
    });
  });
  await assert.rejects(listConversations({
    exe: 'MoectMCP.exe', cwd: 'C:\\Moect', allowedSessions: ['allowed'], timeoutMs: 5000, spawnProcess: h.spawn,
  }), /未授权/);
  assert.deepEqual(h.calls[0].args, ['--session', 'allowed']);
});
