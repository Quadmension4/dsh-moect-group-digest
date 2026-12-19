import { spawn } from 'node:child_process';

const MAX_CATALOG_PAGES = 100;
const MAX_CATALOG_ITEMS = 5000;

/**
 * Moect enforces its read scope per process: every `--session <id>` adds one
 * conversation to the allow-list, while no `--session` flag means all.
 * Always pass the allow-list explicitly. An empty list is only for the
 * metadata-only catalogue client (`listConversations`), never for reading.
 */
export function buildMoectMcpArgs(allowedSessions = []) {
  if (!Array.isArray(allowedSessions)) throw new Error('allowedSessions 必须是数组');
  const ids = [];
  for (const value of allowedSessions) {
    if (typeof value !== 'string' || !value.trim()) {
      throw new Error('allowedSessions 中有无效的会话 ID');
    }
    if (!ids.includes(value)) ids.push(value);
  }
  return ids.flatMap((id) => ['--session', id]);
}

/**
 * Minimal stdio MCP client for the two read-only tools Moect exposes.
 * It deliberately has no dependency on an SDK so the bundle stays self-contained.
 */
export class MoectMcpClient {
  constructor({ exe, cwd, allowedSessions = [], timeoutMs = 30000, spawnProcess = spawn }) {
    this.exe = exe;
    this.cwd = cwd;
    this.allowedSessions = allowedSessions;
    this.timeoutMs = timeoutMs;
    this.spawn = spawnProcess;
    this.child = undefined;
    this.buffer = '';
    this.nextId = 1;
    this.pending = new Map();
    this.stderr = '';
  }

  start() {
    const args = buildMoectMcpArgs(this.allowedSessions);
    this.child = this.spawn(this.exe, args, {
      cwd: this.cwd,
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
    });
    this.child.stdout.setEncoding('utf8');
    this.child.stderr.setEncoding('utf8');
    this.child.stdout.on('data', (chunk) => this.#onData(chunk));
    this.child.stderr.on('data', (chunk) => {
      this.stderr = (this.stderr + chunk).slice(-4000);
    });
    this.child.on('error', (error) => this.#fail(new Error(`无法启动 MoectMCP：${error.message}`)));
    this.child.on('exit', (code, signal) => {
      const suffix = this.stderr.trim().split(/\r?\n/).slice(-2).join(' ').slice(0, 300);
      const detail = suffix ? `：${suffix}` : '';
      this.#fail(new Error(`MoectMCP 已退出（code=${code ?? 'null'}, signal=${signal ?? 'null'}）${detail}`));
    });
  }

  #fail(error) {
    if (this.pending.size === 0) return;
    for (const { reject, timer } of this.pending.values()) {
      clearTimeout(timer);
      reject(error);
    }
    this.pending.clear();
  }

  #write(message) {
    if (!this.child?.stdin?.writable) throw new Error('MoectMCP 的输入通道不可用');
    this.child.stdin.write(`${JSON.stringify(message)}\n`);
  }

  #onData(chunk) {
    this.buffer += chunk;
    for (;;) {
      const newline = this.buffer.indexOf('\n');
      if (newline < 0) break;
      const line = this.buffer.slice(0, newline).trim();
      this.buffer = this.buffer.slice(newline + 1);
      if (!line) continue;
      let message;
      try {
        message = JSON.parse(line);
      } catch {
        continue; // A stray non-protocol line is not a response.
      }
      if (message.id === undefined || message.id === null) continue;
      const waiter = this.pending.get(message.id);
      if (!waiter) continue;
      this.pending.delete(message.id);
      clearTimeout(waiter.timer);
      if (message.error) {
        const text = typeof message.error === 'string' ? message.error : message.error.message;
        waiter.reject(new Error(`MoectMCP 请求失败：${text ?? JSON.stringify(message.error).slice(0, 500)}`));
      } else {
        waiter.resolve(message.result);
      }
    }
  }

  async request(method, params, timeoutMs = this.timeoutMs, signal) {
    if (signal?.aborted) throw new Error('操作已取消');
    if (!this.child || this.child.exitCode !== null) throw new Error('MoectMCP 未在运行');
    const id = this.nextId++;
    return await new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`MoectMCP 响应超时（${method}）`));
      }, timeoutMs);
      timer.unref?.();
      const onAbort = () => {
        if (!this.pending.delete(id)) return;
        clearTimeout(timer);
        reject(new Error('操作已取消'));
      };
      signal?.addEventListener('abort', onAbort, { once: true });
      this.pending.set(id, {
        resolve: (value) => {
          signal?.removeEventListener('abort', onAbort);
          resolve(value);
        },
        reject: (error) => {
          signal?.removeEventListener('abort', onAbort);
          reject(error);
        },
        timer,
      });
      try {
        this.#write({ jsonrpc: '2.0', id, method, params });
      } catch (error) {
        this.pending.delete(id);
        clearTimeout(timer);
        signal?.removeEventListener('abort', onAbort);
        reject(error);
      }
    });
  }

  notify(method, params) {
    this.#write(params === undefined
      ? { jsonrpc: '2.0', method }
      : { jsonrpc: '2.0', method, params });
  }

  async initialize(signal) {
    this.start();
    await this.request('initialize', {
      protocolVersion: '2024-11-05',
      capabilities: {},
      clientInfo: { name: 'dsh-moect-group-digest', version: '0.2.0' },
    }, this.timeoutMs, signal);
    this.notify('notifications/initialized');
  }

  async callTool(name, args, signal) {
    const result = await this.request('tools/call', { name, arguments: args }, this.timeoutMs, signal);
    const text = result?.content?.find?.((block) => block?.type === 'text')?.text;
    if (result?.isError) {
      throw new Error(typeof text === 'string' && text.trim() ? text.trim().slice(0, 1500) : `Moect 工具 ${name} 返回错误`);
    }
    if (typeof text !== 'string') throw new Error(`Moect 工具 ${name} 没有返回文本结果`);
    try {
      return JSON.parse(text);
    } catch {
      throw new Error(`Moect 工具 ${name} 的结果不是有效 JSON`);
    }
  }

  async close() {
    const child = this.child;
    if (!child) return;
    this.child = undefined;
    this.#fail(new Error('MoectMCP 已关闭'));
    try {
      child.stdin.end();
    } catch {
      // Already closed.
    }
    if (child.exitCode !== null || child.signalCode !== null) return;
    await new Promise((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve();
      };
      const timer = setTimeout(() => {
        try {
          child.kill();
        } catch {
          // Exited between the check and kill.
        }
        finish();
      }, 1200);
      timer.unref?.();
      child.once('exit', finish);
    });
  }
}

function cleanConversation(row, allowed) {
  if (!row || typeof row !== 'object') throw new Error('Moect 返回的会话条目不完整');
  const id = row.session_id;
  if (typeof id !== 'string' || !id.trim() || id.length > 256) {
    throw new Error('Moect 返回了无效的会话 ID');
  }
  if (allowed && !allowed.has(id)) throw new Error('Moect 返回了未授权的会话');
  const name = typeof row.name === 'string' && row.name.trim() ? row.name.trim() : id;
  return {
    id,
    name: name.slice(0, 300),
    category: typeof row.category === 'string' ? row.category : '',
    lastMessageAt: typeof row.last_message_at === 'string' ? row.last_message_at : null,
  };
}

/**
 * List conversation metadata for the picker. This helper only calls Moect's
 * `list_conversations`; it never reads messages.
 *
 * `allowedSessions` omitted/empty is used for the owner-facing picker so that
 * every conversation can be offered. Passing a non-empty allow-list restricts
 * the catalogue as well. Actual message reads go through `fetchDayMessages`,
 * which always starts its own process with exactly one `--session` ID.
 */
export async function listConversations({
  exe, cwd, allowedSessions = [], signal, timeoutMs = 45000, spawnProcess = spawn,
}) {
  const client = new MoectMcpClient({ exe, cwd, allowedSessions, timeoutMs, spawnProcess });
  const allowed = Array.isArray(allowedSessions) && allowedSessions.length > 0
    ? new Set(allowedSessions)
    : null;
  const rows = [];
  const seen = new Set();
  let offset = 0;
  let pages = 0;
  try {
    await client.initialize(signal);
    for (;;) {
      if (signal?.aborted) throw new Error('操作已取消');
      const page = await client.callTool('list_conversations', { query: '', offset, limit: 50 }, signal);
      if (!Array.isArray(page?.conversations)) throw new Error('Moect 返回的会话列表格式异常');
      for (const raw of page.conversations) {
        const item = cleanConversation(raw, allowed);
        if (seen.has(item.id)) continue;
        seen.add(item.id);
        rows.push(item);
        if (rows.length > MAX_CATALOG_ITEMS) throw new Error('Moect 的会话数量超出上限');
      }
      pages += 1;
      if (pages > MAX_CATALOG_PAGES) throw new Error('Moect 的会话列表页数超出上限');
      const next = page.next_offset;
      if (next === null || next === undefined) break;
      if (!Number.isInteger(next) || next <= offset) throw new Error('Moect 返回的会话分页位置异常');
      offset = next;
    }
  } finally {
    await client.close();
  }
  return { conversations: rows, pages };
}

/**
 * Read a complete time range from the current Moect snapshot.
 * The MCP subprocess is launched with exactly one allowed conversation.
 * Moect returns newest pages first (ascending inside each page), so pages are
 * put back in chronological order before flattening.
 * `start` and `end` are inclusive ISO 8601 bounds with an explicit offset.
 */
export async function fetchRangeMessages({
  exe, cwd, sessionId, start, end, signal, timeoutMs = 45000, spawnProcess = spawn,
}) {
  if (typeof sessionId !== 'string' || !sessionId.trim()) {
    throw new Error('未指定已授权的会话');
  }
  if (typeof start !== 'string' || !start.trim() || typeof end !== 'string' || !end.trim()) {
    throw new Error('未指定有效的开始与结束时间');
  }
  const client = new MoectMcpClient({
    exe, cwd, allowedSessions: [sessionId], timeoutMs, spawnProcess,
  });
  const chunks = [];
  let cursor;
  let pages = 0;
  try {
    await client.initialize(signal);
    do {
      const args = { session_id: sessionId, start, end, limit: 50 };
      if (cursor) args.cursor = cursor;
      const page = await client.callTool('read_messages', args, signal);
      if (!Array.isArray(page?.messages)) throw new Error('Moect 返回的消息页格式异常');
      if (page.session_id !== sessionId) throw new Error('Moect 返回了其他会话的消息');
      chunks.unshift(page.messages);
      pages += 1;
      cursor = page.next_cursor ?? undefined;
      if (pages > 200) throw new Error('当天的消息页数超出上限，无法完整读取');
    } while (cursor);
  } finally {
    await client.close();
  }
  return { messages: chunks.flat(), pages };
}

/** @deprecated Kept for callers of the 0.2.x client; same bounded-range read. */
export const fetchDayMessages = fetchRangeMessages;
