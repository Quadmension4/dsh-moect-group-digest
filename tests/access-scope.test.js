import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeAllowedSessionIds,
  readMoectSessionArgs,
  replaceMoectSessionArgs,
  sameStringArray,
} from '../lib/access-scope.js';
import { parseDigestInput, resolveConfig } from '../index.js';

test('normalizeAllowedSessionIds accepts arrays and convenient multi-line text', () => {
  assert.deepEqual(normalizeAllowedSessionIds(undefined), []);
  assert.deepEqual(normalizeAllowedSessionIds(['  a  ', 'b', 'a', '']), ['a', 'b']);
  assert.deepEqual(normalizeAllowedSessionIds('a@chatroom\nb, c，d\n\n'), ['a@chatroom', 'b', 'c', 'd']);
  assert.throws(() => normalizeAllowedSessionIds({ a: true }), /数组/);
  assert.throws(() => normalizeAllowedSessionIds([42]), /文本/);
  assert.throws(() => normalizeAllowedSessionIds(['x'.repeat(257)]), /过长/);
});

test('readMoectSessionArgs understands both --session spellings', () => {
  assert.deepEqual(readMoectSessionArgs(undefined), []);
  assert.deepEqual(readMoectSessionArgs(['--data-dir', 'x', '--session', 'a@chatroom', '--session=b', '--session', 'a@chatroom']), ['a@chatroom', 'b']);
  assert.deepEqual(readMoectSessionArgs(['--session']), []);
});

test('replaceMoectSessionArgs narrows the allow-list and preserves unrelated args', () => {
  const original = ['--session', 'old-group', '--data-dir', 'D:\\MoectData', '--session=old-two', '--other', 'value'];
  const next = replaceMoectSessionArgs(original, ['selected@chatroom']);
  assert.deepEqual(next, ['--data-dir', 'D:\\MoectData', '--other', 'value', '--session', 'selected@chatroom']);
  assert.deepEqual(original, ['--session', 'old-group', '--data-dir', 'D:\\MoectData', '--session=old-two', '--other', 'value']);
  assert.deepEqual(replaceMoectSessionArgs(undefined, ['one', 'two', 'one']), ['--session', 'one', '--session', 'two']);
});

test('replaceMoectSessionArgs never produces an empty Moect allow-list', () => {
  assert.throws(() => replaceMoectSessionArgs([], []), /不能为空/);
  assert.throws(() => replaceMoectSessionArgs([], ['  ']), /不能为空/);
  assert.throws(() => replaceMoectSessionArgs('--session old', ['new']), /字符串数组/);
  assert.throws(() => replaceMoectSessionArgs(['--session'], ['new']), /不完整/);
  assert.throws(() => replaceMoectSessionArgs([null], ['new']), /非字符串/);
});

test('sameStringArray only accepts identical arrays', () => {
  assert.equal(sameStringArray(['a'], ['a']), true);
  assert.equal(sameStringArray(['a'], ['a', 'b']), false);
  assert.equal(sameStringArray(undefined, []), false);
});

test('resolveConfig reads the new read-scope settings and keeps old tuning knobs', () => {
  const defaults = resolveConfig({});
  assert.deepEqual(defaults.allowedSessionIds, []);
  assert.equal(defaults.syncMoectMcpAccess, true);
  assert.equal(defaults.freshWindowMs, 30000);
  assert.equal(defaults.pageMaxMessages, 140);
  assert.equal(defaults.wechatExe, '');
  assert.equal(defaults.moectExe, '');
  assert.equal(defaults.moectMcpExe, '');

  const custom = resolveConfig({
    allowedSessionIds: ['a@chatroom', 'b'],
    syncMoectMcpAccess: false,
    pageMaxMessages: 2,
    pageMaxChars: 160,
    catalogCacheMs: 0,
  });
  assert.deepEqual(custom.allowedSessionIds, ['a@chatroom', 'b']);
  assert.equal(custom.syncMoectMcpAccess, false);
  assert.equal(custom.pageMaxMessages, 2);
  assert.equal(custom.pageMaxChars, 160);
  assert.equal(custom.catalogCacheMs, 0);

  const located = resolveConfig({
    wechatExe: 'C:\\Apps\\Weixin\\Weixin.exe',
    moectExe: 'D:\\Apps\\Moect\\Moect.exe',
  });
  assert.equal(located.wechatExe, 'C:\\Apps\\Weixin\\Weixin.exe');
  assert.equal(located.moectExe, 'D:\\Apps\\Moect\\Moect.exe');
  assert.equal(located.moectMcpExe, 'D:\\Apps\\Moect\\MoectMCP.exe');
});

test('parseDigestInput supports full dates, names with spaces, and arbitrary HH:mm ranges', () => {
  const now = new Date('2026-12-19T10:00:00Z');
  const pick = (value) => {
    const parsed = parseDigestInput(value, now);
    return { date: parsed.date, startTime: parsed.startTime, endTime: parsed.endTime, selector: parsed.selector };
  };
  assert.deepEqual(pick(''), { date: '2026-12-19', startTime: '00:00', endTime: '24:00', selector: '' });
  assert.deepEqual(pick('2026-12-18'), { date: '2026-12-18', startTime: '00:00', endTime: '24:00', selector: '' });
  assert.deepEqual(pick('我的 群'), { date: '2026-12-19', startTime: '00:00', endTime: '24:00', selector: '我的 群' });
  assert.deepEqual(pick('我的 群 2026-12-18'), { date: '2026-12-18', startTime: '00:00', endTime: '24:00', selector: '我的 群' });
  assert.deepEqual(pick('2026-12-18 我的 群'), { date: '2026-12-18', startTime: '00:00', endTime: '24:00', selector: '我的 群' });
  assert.deepEqual(pick('我的 群 2026-12-18 --from=09:30 --to=18:45'), { date: '2026-12-18', startTime: '09:30', endTime: '18:45', selector: '我的 群' });
  assert.deepEqual(pick('--date 2026-12-19 --from 9:05 --to 24:00'), { date: '2026-12-19', startTime: '09:05', endTime: '24:00', selector: '' });
  assert.deepEqual(pick('--to=12:00'), { date: '2026-12-19', startTime: '00:00', endTime: '12:00', selector: '' });
  assert.throws(() => parseDigestInput('2026-13-40', now), /不是有效日期/);
  assert.throws(() => parseDigestInput('--date=2026-12-19 --from=18:00 --to=09:00', now), /必须晚于开始时间/);
  assert.throws(() => parseDigestInput('--date=2026-12-19 --from=25:00', now), /开始时间/);
  assert.throws(() => parseDigestInput('--date=2026-12-19 --to=24:01', now), /结束时间/);
  assert.throws(() => parseDigestInput('--date=2026-12-19 --date=2026-12-18', now), /只能指定一次/);
  assert.throws(() => parseDigestInput('--date=2026-12-19 2026-12-18', now), /日期只能指定一次/);
  assert.throws(() => parseDigestInput('--unknown=1', now), /未知选项/);
});
