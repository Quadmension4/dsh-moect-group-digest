import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { apply } from '../index.js';
import { REVOKED_SESSION_ID } from '../lib/access-scope.js';
import { todayInShanghai } from '../lib/moect-sync.js';

const DEFAULT_CATALOG = [
  { id: 'group-1@chatroom', name: '测试群', category: 'group', lastMessageAt: '2026-12-19T10:00:00+08:00' },
  { id: 'friend-1', name: '好友甲', category: 'friend', lastMessageAt: '2026-12-19T09:00:00+08:00' },
  { id: 'official-1', name: '示例公众号', category: 'official', lastMessageAt: null },
  { id: 'other-1', name: '文件助手', category: 'other', lastMessageAt: null },
];

const DEFAULT_MESSAGES = Array.from({ length: 5 }, (_, index) => ({
  time: `2026-12-19T09:0${index}:00+08:00`,
  sender: index % 2 === 0 ? '甲' : '乙',
  kind: 'text',
  text: `m${index + 1}`,
}));

function createHarness(options = {}) {
  const rawConfig = {
    pageMaxMessages: 2,
    pageMaxChars: 100000,
    catalogCacheMs: 0,
    // Fixtures only: real installs must provide paths in their own plugin config.
    wechatExe: 'C:\\Fixture\\Weixin\\Weixin.exe',
    moectExe: 'C:\\Fixture\\Moect\\Moect.exe',
    moectMcpExe: 'C:\\Fixture\\Moect\\MoectMCP.exe',
    ...(options.config || {}),
  };
  const catalog = options.catalog || DEFAULT_CATALOG;
  const ownEntry = {
    options: { id: 'moect-group-digest', name: 'dsh-moect-group-digest', config: rawConfig },
    fiber: {},
  };
  const mcpEntry = options.mcpConfig === null ? null : {
    options: {
      id: 'mcp-moect',
      name: '@deepseek-ai/dsh-mcp-client',
      config: options.mcpConfig || {
        serverName: 'moect',
        transport: 'stdio',
        command: 'E:\\Tools\\Moect\\MoectMCP.exe',
        cwd: 'E:\\Tools\\Moect',
        args: ['--data-dir', 'D:\\MoectData', '--session', 'group-1@chatroom'],
      },
    },
    fiber: {},
  };
  const mcpEdits = [];
  const ownEdits = [];
  const warnings = [];
  const refreshes = [];
  const fetches = [];
  const catalogCalls = [];
  const prompts = [];
  const disposers = [];
  let registered;

  const editor = {
    entries: () => [ownEntry, ...(mcpEntry ? [mcpEntry] : [])],
    edit: async (entry, change) => {
      if (entry === mcpEntry) {
        if (options.failMcpEdit) throw new Error('mcp edit rejected by test');
        const next = change(structuredClone(entry.options.config));
        mcpEdits.push(next);
        entry.options.config = next;
      } else if (entry === ownEntry) {
        if (options.failOwnEdit) throw new Error('own edit rejected by test');
        const next = change(structuredClone(entry.options.config));
        ownEdits.push(next);
        entry.options.config = next;
      } else {
        throw new Error('unknown config entry');
      }
    },
  };

  const sync = {
    lastSync: null,
    async refresh(signal) {
      refreshes.push({ at: Date.now(), aborted: signal?.aborted === true });
      if (options.refresh) return await options.refresh(signal, sync);
      const result = {
        snapshotRoot: 'memory://snapshot',
        importedAt: '2026-12-19 20:00',
        finishedAt: new Date().toISOString(),
        detail: '',
      };
      sync.lastSync = { ...result, at: Date.now(), date: todayInShanghai() };
      return result;
    },
  };

  const ctx = {
    fiber: { entry: ownEntry },
    logger: { warn: (message) => warnings.push(String(message)) },
    get(name) {
      if (name === 'configEditor') return options.editor === false ? undefined : editor;
      return undefined;
    },
    effect(callback) {
      const disposer = callback();
      if (typeof disposer === 'function') disposers.push(disposer);
      return disposer;
    },
    tools: { register(tool) { registered.tool = tool; return () => {}; } },
    commands: { register(command) { registered.command = command; return () => {}; } },
    webServer: { register(route) { registered.route = route; return () => {}; } },
    sessionController: {
      async prompt(request, signal) {
        prompts.push({ request, signal });
        if (options.promptError) throw options.promptError;
        return { accepted: true };
      },
    },
  };
  registered = {};
  apply(ctx, rawConfig, {
    syncService: sync,
    async fetchRangeMessages(args) {
      fetches.push(args);
      if (options.fetchError) throw options.fetchError;
      return { messages: options.messages || DEFAULT_MESSAGES, pages: 1 };
    },
    async listConversations(args) {
      catalogCalls.push(args);
      if (options.catalogError) throw options.catalogError;
      return { conversations: structuredClone(catalog), pages: 1 };
    },
  });

  async function api(endpoint, body = {}, peer = { principal: { kind: 'owner' } }, method = 'POST') {
    const req = Readable.from([Buffer.from(JSON.stringify(body))]);
    req.method = method;
    req.url = `/moect-group-digest/api${endpoint}`;
    for (const key of Object.keys(peer || {})) {
      if (key === 'signal') req[key] = peer[key];
    }
    const res = {
      statusCode: 0,
      headers: {},
      body: '',
      writeHead(code, headers) { this.statusCode = code; this.headers = headers; },
      end(text) { this.body = text; },
    };
    await registered.route.handler(req, res, peer);
    return { status: res.statusCode, headers: res.headers, json: res.body ? JSON.parse(res.body) : null };
  }

  function command(rawInput, agent = { id: 'dsh-session-1', status: 'idle' }) {
    return registered.command.handler({ agent, rawInput, signal: new AbortController().signal });
  }

  function tool(args, signal = new AbortController().signal) {
    return registered.tool.execute(args, { signal, agent: { id: 'dsh-session-1' } });
  }

  function dispose() {
    while (disposers.length > 0) disposers.pop()();
  }

  return {
    ctx, editor, ownEntry, mcpEntry, sync, registered,
    mcpEdits, ownEdits, warnings, refreshes, fetches, catalogCalls, prompts, api, command, tool, dispose,
  };
}

test('options are owner-only and return the full catalogue without reading messages', async () => {
  const h = createHarness();
  try {
    const denied = await h.api('/options', {}, { principal: { kind: 'viewer' } });
    assert.equal(denied.status, 403);
    assert.equal(h.catalogCalls.length, 0);
    const anonymous = await h.api('/options', {}, {});
    assert.equal(anonymous.status, 403);

    const response = await h.api('/options', {});
    assert.equal(response.status, 200);
    assert.equal(response.json.ok, true);
    assert.equal(response.headers['cache-control'], 'no-store');
    const result = response.json.result;
    assert.equal(result.conversations.length, 4);
    assert.deepEqual(result.allowedSessionIds, []);
    assert.equal(h.catalogCalls.length, 1);
    assert.equal(typeof h.catalogCalls[0].timeoutMs, 'number');
    assert.deepEqual(h.catalogCalls[0].allowedSessions, []);
    assert.equal(h.fetches.length, 0);
    assert.equal(h.refreshes.length, 0);
    assert.equal(result.capabilities.editScope, true);

    // The pre-existing single-session mcp-moect permission is treated as the
    // current explicit grant, and its title is resolved lazily from Moect.
    assert.equal(result.active.conversation.id, 'group-1@chatroom');
    assert.equal(result.active.conversation.name, '测试群');
    assert.equal(result.active.conversation.category, 'group');
    assert.equal(result.permission.managed, true);
    assert.equal(result.permission.hydrated, true);
  } finally { h.dispose(); }
});

test('select narrows mcp-moect to the clicked conversation, preserves other args, and revokes the old cursor', async () => {
  const h = createHarness();
  try {
    const selected = await h.api('/select', { conversationId: 'friend-1' });
    assert.equal(selected.status, 200);
    assert.equal(selected.json.result.conversation.name, '好友甲');
    assert.equal(selected.json.result.permission.managed, true);
    assert.deepEqual(h.mcpEntry.options.config.args, ['--data-dir', 'D:\\MoectData', '--session', 'friend-1']);
    assert.equal(h.mcpEdits.length, 1);
    assert.equal(h.mcpEdits[0].serverName, 'moect');
    assert.equal(h.mcpEdits[0].cwd, 'E:\\Tools\\Moect');
    assert.equal(h.fetches.length, 0);
    assert.equal(h.refreshes.length, 0);

    const firstAgent = { id: 'dsh-session-1', status: 'idle' };
    const result = await h.command('', firstAgent);
    assert.equal(result.kind, 'success', result.text);
    assert.match(result.text, /好友甲/);
    assert.equal(h.prompts.length, 1);
    assert.match(h.prompts[0].request.content[0].text, /好友甲/);
    assert.match(h.prompts[0].request.content[0].text, new RegExp(todayInShanghai()));
    assert.match(h.prompts[0].request.content[0].text, /00:00–24:00/);
    assert.match(h.prompts[0].request.content[0].text, /start_time 传 "00:00"，end_time 传 "24:00"/);
    assert.match(h.prompts[0].request.content[0].text, /moect_group_daily_summary/);
    assert.equal(h.refreshes.length, 1);
    const duplicate = await h.command('', firstAgent);
    assert.equal(duplicate.kind, 'error');
    assert.match(duplicate.text, /已有一份/);
    assert.equal(h.prompts.length, 1);

    const otherAgent = await h.command('', { id: 'dsh-session-2', status: 'idle' });
    assert.equal(otherAgent.kind, 'success');
    assert.equal(h.prompts.length, 2);
    assert.equal(h.refreshes.length, 2);

    const page1 = await h.tool({ date: '2026-12-19' });
    // The tool reused the just-synced snapshot instead of clicking Moect again.
    assert.equal(h.refreshes.length, 2);
    assert.equal(h.fetches.length, 1);
    assert.equal(h.fetches[0].sessionId, 'friend-1');
    assert.equal(h.fetches[0].start, '2026-12-19T00:00:00+08:00');
    assert.equal(h.fetches[0].end, '2026-12-19T23:59:59+08:00');
    assert.equal(page1.conversation.id, 'friend-1');
    assert.deepEqual(page1.range, { startTime: '00:00', endTime: '24:00' });
    assert.equal(page1.snapshot.mode, 'reused');
    assert.deepEqual(page1.messages.map((item) => item.text), ['m1', 'm2']);
    assert.equal(page1.page.count, 2);
    assert.equal(page1.page.hasMore, true);
    const rendered = h.registered.tool.output.render({}, page1)[0].text;
    assert.match(rendered, /会话：好友甲（friend-1）/);
    assert.match(rendered, /类型：好友单聊/);
    assert.match(rendered, /时段：00:00–24:00（包含开始时刻，不包含结束时刻）/);
    assert.match(rendered, /所选时段共 5 条记录、2 位发言者/);
    assert.match(rendered, new RegExp(`next_cursor: ${page1.page.next_cursor}`));

    const page2 = await h.tool({ date: '2026-12-19', cursor: page1.page.next_cursor });
    assert.deepEqual(page2.messages.map((item) => item.text), ['m3', 'm4']);
    assert.equal(page2.page.number, 2);
    assert.equal(page2.page.start, 3);
    assert.equal(page2.page.end, 4);
    const page3 = await h.tool({ date: '2026-12-19', cursor: page2.page.next_cursor });
    assert.deepEqual(page3.messages.map((item) => item.text), ['m5']);
    assert.equal(page3.page.next_cursor, null);
    assert.match(h.registered.tool.output.render({}, page3)[0].text, /next_cursor: null/);
    assert.equal(h.fetches.length, 1);
    assert.equal(h.refreshes.length, 2);

    assert.equal((await h.api('/select', { conversationId: 'official-1' })).status, 200);
    assert.deepEqual(h.mcpEntry.options.config.args, ['--data-dir', 'D:\\MoectData', '--session', 'official-1']);
    await assert.rejects(h.tool({ date: '2026-12-19', cursor: page2.page.next_cursor }), /分页游标不存在或已过期/);
    const officialPage = await h.tool({ date: '2026-12-19' });
    assert.equal(officialPage.conversation.id, 'official-1');
    assert.equal(h.fetches.length, 2);
    assert.equal(h.fetches[1].sessionId, 'official-1');
    assert.match(h.registered.tool.output.render({}, officialPage)[0].text, /类型：公众号/);

    const revoked = await h.api('/revoke', {});
    assert.equal(revoked.status, 200);
    assert.deepEqual(h.mcpEntry.options.config.args, ['--data-dir', 'D:\\MoectData', '--session', REVOKED_SESSION_ID]);
    const optionsAfter = await h.api('/options', {});
    assert.equal(optionsAfter.json.result.active, null);
    await assert.rejects(h.tool({ date: '2026-12-19' }), /尚未授权任何 Moect 会话/);
    assert.equal(h.fetches.length, 2);
    assert.equal(h.warnings.length, 0);
  } finally { h.dispose(); }
});

test('read scope edits persist through configEditor, filter selection, and revoke an excluded grant', async () => {
  const h = createHarness({ config: { allowedSessionIds: ['group-1@chatroom'] } });
  try {
    let options = await h.api('/options', {});
    assert.deepEqual(options.json.result.allowedSessionIds, ['group-1@chatroom']);
    // mcp-moect already allowed exactly this conversation, so it is the
    // hydrated active grant until the user chooses another one.
    assert.equal(options.json.result.active.conversation.id, 'group-1@chatroom');
    const blocked = await h.api('/select', { conversationId: 'friend-1' });
    assert.equal(blocked.status, 403);
    assert.match(blocked.json.error.message, /读取范围/);
    assert.equal(h.mcpEdits.length, 0);

    const widened = await h.api('/scope', { allowedSessionIds: ['group-1@chatroom', 'friend-1'] });
    assert.equal(widened.status, 200);
    assert.equal(widened.json.result.saved, true);
    assert.equal(widened.json.result.revoked, false);
    assert.deepEqual(h.ownEntry.options.config.allowedSessionIds, ['group-1@chatroom', 'friend-1']);
    assert.deepEqual(h.ownEdits[0], { ...h.ownEdits[0], allowedSessionIds: ['group-1@chatroom', 'friend-1'] });
    assert.equal(h.ownEdits[0].pageMaxMessages, 2);
    options = await h.api('/options', {});
    assert.deepEqual(options.json.result.allowedSessionIds, ['group-1@chatroom', 'friend-1']);
    assert.equal(options.json.result.active.conversation.id, 'group-1@chatroom');

    const selected = await h.api('/select', { conversationId: 'friend-1' });
    assert.equal(selected.status, 200);
    assert.deepEqual(h.mcpEntry.options.config.args, ['--data-dir', 'D:\\MoectData', '--session', 'friend-1']);
    options = await h.api('/options', {});
    assert.equal(options.json.result.active.conversation.id, 'friend-1');

    const badPayload = await h.api('/scope', { allowedSessionIds: 'friend-1' });
    assert.equal(badPayload.status, 400);
    const unknown = await h.api('/scope', { allowedSessionIds: ['does-not-exist'] });
    assert.equal(unknown.status, 400);
    assert.match(unknown.json.error.message, /不在 Moect 当前快照中/);

    const narrowed = await h.api('/scope', { allowedSessionIds: ['group-1@chatroom'] });
    assert.equal(narrowed.status, 200);
    assert.equal(narrowed.json.result.revoked, true);
    assert.deepEqual(h.ownEntry.options.config.allowedSessionIds, ['group-1@chatroom']);
    assert.deepEqual(h.mcpEntry.options.config.args, ['--data-dir', 'D:\\MoectData', '--session', REVOKED_SESSION_ID]);
    options = await h.api('/options', {});
    assert.equal(options.json.result.active, null);
    await assert.rejects(h.tool({ date: '2026-12-19' }), /尚未授权任何 Moect 会话/);
    assert.equal((await h.api('/select', { conversationId: 'friend-1' })).status, 403);

    const unrestricted = await h.api('/scope', { allowedSessionIds: [] });
    assert.equal(unrestricted.status, 200);
    assert.equal(Object.hasOwn(h.ownEntry.options.config, 'allowedSessionIds'), false);
    options = await h.api('/options', {});
    assert.deepEqual(options.json.result.allowedSessionIds, []);
    assert.equal((await h.api('/select', { conversationId: 'official-1' })).status, 200);
  } finally { h.dispose(); }
});

test('slash command selects by name or ID, accepts a date, and fails clearly without a grant', async () => {
  const noGrant = createHarness({
    mcpConfig: { serverName: 'moect', transport: 'stdio', command: 'E:\\Tools\\Moect\\MoectMCP.exe', args: [] },
  });
  try {
    const empty = await noGrant.command('');
    assert.equal(empty.kind, 'error');
    assert.match(empty.text, /尚未授权任何 Moect 会话/);
    assert.match(empty.text, /\/group-digest 会话名或ID \[YYYY-MM-DD\]/);
    assert.equal(noGrant.refreshes.length, 0);
    assert.equal(noGrant.prompts.length, 0);

    const unknown = await noGrant.command('没有这个会话');
    assert.equal(unknown.kind, 'error');
    assert.match(unknown.text, /没有找到名为「没有这个会话」/);
    assert.equal(noGrant.refreshes.length, 0);

    const byName = await noGrant.command('好友甲 2026-12-18');
    assert.equal(byName.kind, 'success', byName.text);
    assert.deepEqual(noGrant.mcpEntry.options.config.args, ['--session', 'friend-1']);
    assert.equal(noGrant.refreshes.length, 1);
    assert.match(noGrant.prompts[0].request.content[0].text, /好友甲/);
    assert.match(noGrant.prompts[0].request.content[0].text, /2026-12-18/);

    // Once selected, the command without a selector uses the current grant.
    const current = await noGrant.command('2026-12-17', { id: 'dsh-session-2', status: 'idle' });
    assert.equal(current.kind, 'success', current.text);
    assert.match(noGrant.prompts[1].request.content[0].text, /2026-12-17/);
    assert.match(noGrant.prompts[1].request.content[0].text, /好友甲/);
  } finally { noGrant.dispose(); }

  const byId = createHarness();
  try {
    const result = await byId.command('official-1');
    assert.equal(result.kind, 'success', result.text);
    assert.deepEqual(byId.mcpEntry.options.config.args, ['--data-dir', 'D:\\MoectData', '--session', 'official-1']);
    assert.match(byId.prompts[0].request.content[0].text, /示例公众号/);
  } finally { byId.dispose(); }
});

test('syncMoectMcpAccess false leaves the built-in MCP config alone but still reads only the selected conversation', async () => {
  const h = createHarness({ config: { syncMoectMcpAccess: false } });
  try {
    const before = structuredClone(h.mcpEntry.options.config.args);
    let options = await h.api('/options', {});
    assert.equal(options.json.result.active, null);
    const selected = await h.api('/select', { conversationId: 'friend-1' });
    assert.equal(selected.status, 200);
    assert.deepEqual(selected.json.result.permission, { managed: false, reason: 'disabled' });
    assert.deepEqual(h.mcpEntry.options.config.args, before);
    assert.equal(h.mcpEdits.length, 0);
    options = await h.api('/options', {});
    assert.equal(options.json.result.active.conversation.id, 'friend-1');
    const page = await h.tool({ date: '2026-12-19' });
    assert.equal(page.conversation.id, 'friend-1');
    assert.equal(h.fetches[0].sessionId, 'friend-1');
    await h.api('/revoke', {});
    assert.deepEqual(h.mcpEntry.options.config.args, before);
  } finally { h.dispose(); }
});

test('a rejected mcp-moect edit fails closed, while a profile without that row still uses the local scope', async () => {
  const failing = createHarness({ failMcpEdit: true });
  try {
    const response = await failing.api('/select', { conversationId: 'friend-1' });
    assert.equal(response.status, 500);
    assert.match(response.json.error.message, /更新 Moect MCP 的读取范围失败/);
    const options = await failing.api('/options', {});
    assert.equal(options.json.result.active.conversation.id, 'group-1@chatroom');
    const failedRevoke = await failing.api('/revoke', {});
    assert.equal(failedRevoke.status, 502);
    assert.equal(failedRevoke.json.error.revoked, true);
    assert.equal(failedRevoke.json.error.active, null);
    assert.match(failedRevoke.json.error.message, /本插件已撤销授权/);
    const afterFailedRevoke = await failing.api('/options', {});
    assert.equal(afterFailedRevoke.json.result.active, null);
    await assert.rejects(failing.tool({ date: '2026-12-19' }), /尚未授权任何 Moect 会话/);
    assert.deepEqual(failing.mcpEntry.options.config.args, ['--data-dir', 'D:\\MoectData', '--session', 'group-1@chatroom']);
  } finally { failing.dispose(); }

  const noRow = createHarness({ mcpConfig: null });
  try {
    const selected = await noRow.api('/select', { conversationId: 'friend-1' });
    assert.equal(selected.status, 200);
    assert.equal(selected.json.result.permission.managed, false);
    assert.equal(selected.json.result.permission.reason, 'not-found');
    const page = await noRow.tool({ date: '2026-12-19' });
    assert.equal(page.conversation.id, 'friend-1');
    assert.equal(noRow.fetches[0].sessionId, 'friend-1');
  } finally { noRow.dispose(); }
});

test('a failed scope save reports that an excluded active grant was already revoked', async () => {
  const h = createHarness({ failOwnEdit: true });
  try {
    const options = await h.api('/options', {});
    assert.equal(options.json.result.active.conversation.id, 'group-1@chatroom');
    const failed = await h.api('/scope', { allowedSessionIds: ['friend-1'] });
    assert.equal(failed.status, 500);
    assert.equal(failed.json.error.revoked, true);
    assert.equal(failed.json.error.active, null);
    assert.match(failed.json.error.message, /读取范围没有保存/);
    // Revocation happened before the write, so both layers fail closed even
    // though the new scope itself was rejected.
    assert.deepEqual(h.mcpEntry.options.config.args, ['--data-dir', 'D:\\MoectData', '--session', REVOKED_SESSION_ID]);
    assert.equal(h.ownEntry.options.config.allowedSessionIds, undefined);
    const after = await h.api('/options', {});
    assert.equal(after.json.result.active, null);
    await assert.rejects(h.tool({ date: '2026-12-19' }), /尚未授权任何 Moect 会话/);
  } finally { h.dispose(); }

  const unrelated = createHarness({ failOwnEdit: true });
  try {
    // The active conversation stays inside the new scope, so nothing is
    // revoked and the error must not claim otherwise.
    const failed = await unrelated.api('/scope', { allowedSessionIds: ['group-1@chatroom', 'friend-1'] });
    assert.equal(failed.status, 500);
    assert.notEqual(failed.json.error.revoked, true);
    const after = await unrelated.api('/options', {});
    assert.equal(after.json.result.active.conversation.id, 'group-1@chatroom');
    assert.equal((await unrelated.tool({ date: '2026-12-19' })).conversation.id, 'group-1@chatroom');
  } finally { unrelated.dispose(); }
});

test('full date plus arbitrary minute range flows through command, prompt, tool bounds, rendering, and cursor checks', async () => {
  const h = createHarness();
  try {
    const result = await h.command('好友甲 --date=2026-12-18 --from=09:30 --to=18:45');
    assert.equal(result.kind, 'success', result.text);
    assert.match(result.text, /2026-12-18 09:30–18:45/);
    assert.equal(h.prompts.length, 1);
    const prompt = h.prompts[0].request.content[0].text;
    assert.match(prompt, /2026-12-18 09:30–18:45（北京时间）/);
    assert.match(prompt, /date 传 "2026-12-18"，start_time 传 "09:30"，end_time 传 "18:45"/);
    assert.doesNotMatch(prompt, /今天/);
    assert.equal(h.refreshes.length, 1);

    const page1 = await h.tool({ date: '2026-12-18', start_time: '9:30', end_time: '18:45' });
    assert.equal(h.refreshes.length, 1);
    assert.equal(h.fetches.length, 1);
    assert.equal(h.fetches[0].sessionId, 'friend-1');
    assert.equal(h.fetches[0].start, '2026-12-18T09:30:00+08:00');
    assert.equal(h.fetches[0].end, '2026-12-18T18:44:59+08:00');
    assert.equal(h.fetches[0].date, undefined);
    assert.deepEqual(page1.range, { startTime: '09:30', endTime: '18:45' });
    assert.equal(page1.date, '2026-12-18');
    assert.deepEqual(page1.messages.map((item) => item.text), ['m1', 'm2']);
    const rendered = h.registered.tool.output.render({}, page1)[0].text;
    assert.match(rendered, /会话快照 · 时段总结数据/);
    assert.match(rendered, /日期：2026-12-18（北京时间/);
    assert.match(rendered, /时段：09:30–18:45（包含开始时刻，不包含结束时刻）/);
    assert.match(rendered, /所选时段共 5 条记录、2 位发言者/);
    assert.match(rendered, /本页尚未覆盖所选时段（09:30–18:45）/);

    const cursor = page1.page.next_cursor;
    await assert.rejects(h.tool({ date: '2026-12-18', start_time: '09:00', end_time: '18:45', cursor }), /与本次 start_time 不一致/);
    await assert.rejects(h.tool({ date: '2026-12-18', start_time: '09:30', end_time: '18:00', cursor }), /与本次 end_time 不一致/);
    await assert.rejects(h.tool({ date: '2026-12-19', cursor }), /与本次 date 不一致/);
    const continued = await h.tool({ cursor });
    assert.deepEqual(continued.messages.map((item) => item.text), ['m3', 'm4']);
    assert.equal(continued.range.endTime, '18:45');
    assert.equal(h.fetches.length, 1);

    await assert.rejects(h.tool({ date: '2026-12-18', start_time: '18:45', end_time: '09:30' }), /结束时间（09:30）必须晚于开始时间（18:45）/);
    await assert.rejects(h.tool({ date: '2026-12-18', start_time: '24:00' }), /开始时间必须早于 24:00/);
    await assert.rejects(h.tool({ date: '2026-02-30', start_time: '00:00', end_time: '24:00' }), /不是有效日期/);
    assert.equal(h.fetches.length, 1);
    assert.equal(h.refreshes.length, 1);
  } finally { h.dispose(); }
});
