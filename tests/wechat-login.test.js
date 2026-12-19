import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ensureWechatLogin, MoectSyncError, wechatLoginStateOf } from '../lib/moect-sync.js';

function state(kind, extra = {}) {
  return {
    ok: true,
    wechatWindow: true,
    moectWindow: false,
    wechatReady: kind === 'ready',
    wechatAutoLogin: kind === 'auto_login',
    wechatEntering: kind === 'entering',
    wechatQrLogin: kind === 'qr_login',
    wechatAlreadyLoggedInNotice: kind === 'notice',
    wechatLoginState: kind,
    ...extra,
  };
}

function scenario({ initial, after = [], replies = [], timeoutMs = 30000, pollMs = 650 }) {
  let time = 0;
  let probeIndex = 0;
  let actIndex = 0;
  const calls = { probe: 0, act: 0 };
  const context = {
    initialState: initial,
    probe: async () => {
      calls.probe += 1;
      const next = after.length === 0
        ? initial
        : after[Math.min(probeIndex++, after.length - 1)];
      return next;
    },
    act: async () => {
      calls.act += 1;
      if (replies.length === 0) throw new Error('unexpected login action');
      return replies[Math.min(actIndex++, replies.length - 1)];
    },
    wait: async (ms) => { time += ms; },
    now: () => time,
    timeoutMs,
    pollMs,
  };
  return { context, calls };
}

async function failsWith(promise, code, pattern) {
  await assert.rejects(promise, (error) => {
    assert.ok(error instanceof MoectSyncError);
    assert.equal(error.code, code);
    if (pattern) assert.match(error.message, pattern);
    return true;
  });
}

test('WeChat already in the main window needs no probe or extra click', async () => {
  const ready = state('ready');
  const result = await ensureWechatLogin({
    initialState: ready,
    probe: () => assert.fail('ready must not probe again'),
    act: () => assert.fail('ready must not act'),
    wait: () => assert.fail('ready must not wait'),
  });
  assert.equal(result, ready);
});

test('direct-login prompt is clicked once and the main window is then awaited', async () => {
  const ready = state('ready', { moectWindow: true });
  const { context, calls } = scenario({
    initial: state('auto_login'),
    after: [state('entering'), ready],
    replies: [{ ok: true, action: 'clicked_enter_wechat', method: 'uia-invoke' }],
  });
  const result = await ensureWechatLogin(context);
  assert.equal(result, ready);
  assert.equal(calls.act, 1);
  assert.equal(calls.probe, 2);
});

test('the already-logged-in notice is dismissed and observation continues to ready', async () => {
  const { context, calls } = scenario({
    initial: state('notice'),
    after: [state('ready')],
    replies: [{ ok: true, action: 'dismissed_notice' }],
  });
  const result = await ensureWechatLogin(context);
  assert.equal(wechatLoginStateOf(result), 'ready');
  assert.equal(calls.act, 1);
  assert.equal(calls.probe, 1);
});

test('clicking direct login then dismissing the notice is supported as one flow', async () => {
  const { context, calls } = scenario({
    initial: state('auto_login'),
    after: [state('notice'), state('ready')],
    replies: [
      { ok: true, action: 'clicked_enter_wechat', method: 'uia-invoke+native-click' },
      { ok: true, action: 'dismissed_notice', method: 'uia-invoke' },
    ],
  });
  const result = await ensureWechatLogin(context);
  assert.equal(wechatLoginStateOf(result), 'ready');
  assert.equal(calls.act, 2);
  assert.equal(calls.probe, 2);
});

test('QR-code login is skipped without pressing anything and reports what the user must do', async () => {
  const { context, calls } = scenario({ initial: state('qr_login') });
  await failsWith(ensureWechatLogin(context), 'wechat_login_required', /扫码登录[\s\S]*不会代为扫码或完成手机验证/);
  assert.equal(calls.act, 0);
  assert.equal(calls.probe, 0);
});

test('a verification screen shown after the direct-login click is not clicked again', async () => {
  const { context, calls } = scenario({
    initial: state('auto_login'),
    after: [state('qr_login')],
    replies: [{ ok: true, action: 'clicked_enter_wechat' }],
  });
  await failsWith(ensureWechatLogin(context), 'wechat_login_required', /扫码或完成手机验证/);
  assert.equal(calls.act, 1);
  assert.equal(calls.probe, 1);
});

test('a direct-login prompt that never resolves times out after exactly one click', async () => {
  const { context, calls } = scenario({
    initial: state('auto_login'),
    replies: [{ ok: true, action: 'clicked_enter_wechat' }],
    timeoutMs: 1950,
  });
  await failsWith(ensureWechatLogin(context), 'wechat_login_not_completed', /已点击微信的「进入微信」[\s\S]*手机确认/);
  assert.equal(calls.act, 1);
  assert.ok(calls.probe >= 2);
});

test('unknown login state is only observed and becomes a manual-login error on timeout', async () => {
  const { context, calls } = scenario({
    initial: state('needs_user'),
    timeoutMs: 1300,
  });
  await failsWith(ensureWechatLogin(context), 'wechat_login_required', /不会代为验证/);
  assert.equal(calls.act, 0);
  assert.equal(calls.probe, 2);
});

test('repeated click failures are reported as such and never presented as a successful login', async () => {
  const { context, calls } = scenario({
    initial: state('auto_login'),
    replies: [{ ok: false, action: 'clicked_enter_wechat_failed' }],
    timeoutMs: 1300,
  });
  await failsWith(ensureWechatLogin(context), 'wechat_login_click_failed', /无法自动点击微信的「进入微信」[\s\S]*clicked_enter_wechat_failed/);
  assert.equal(calls.act, 3);
});

test('a stuck already-logged-in notice gives up after three dismiss attempts', async () => {
  const { context, calls } = scenario({
    initial: state('notice'),
    replies: [{ ok: true, action: 'dismissed_notice' }],
  });
  await failsWith(ensureWechatLogin(context), 'wechat_login_notice_stuck', /该账号已登录/);
  assert.equal(calls.act, 3);
});

test('probe results from older script variants are classified safely without auto-clicking', () => {
  assert.equal(wechatLoginStateOf({ wechatWindow: true, wechatReady: true }), 'ready');
  assert.equal(wechatLoginStateOf({ wechatWindow: true, wechatAutoLogin: true }), 'auto_login');
  assert.equal(wechatLoginStateOf({ wechatWindow: true, wechatQrLogin: true }), 'qr_login');
  assert.equal(wechatLoginStateOf({ wechatWindow: true, wechatEntering: true }), 'entering');
  assert.equal(wechatLoginStateOf({ wechatWindow: true }), 'needs_user');
  assert.equal(wechatLoginStateOf({}), 'absent');
});

test('window automation exposes a dedicated direct-login mode with the exact two allowed controls', () => {
  const source = readFileSync(new URL('../scripts/window-automation.ps1', import.meta.url), 'utf8');
  assert.match(source, /ValidateSet\('Probe', 'Reconnect', 'WechatLogin'\)/);
  assert.ok(source.includes('6L+b5YWl5b6u5L+h'), 'direct-login button label');
  assert.ok(source.includes('5oiR55+l6YGT5LqG'), 'already-logged-in notice button label');
  assert.match(source, /action = 'clicked_enter_wechat'/);
  assert.match(source, /action = 'dismissed_notice'/);
  assert.match(source, /action = 'already_ready'/);
  assert.match(source, /wechatLoginState/);
});
