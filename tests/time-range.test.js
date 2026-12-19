import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMoectBounds,
  describeRange,
  normalizeTime,
  normalizeTimeRange,
  timeToMinutes,
} from '../lib/time-range.js';

test('normalizeTime accepts minute precision and only allows 24:00 as an end boundary', () => {
  assert.equal(normalizeTime('00:00'), '00:00');
  assert.equal(normalizeTime('9:05'), '09:05');
  assert.equal(normalizeTime(' 23:59 '), '23:59');
  assert.equal(normalizeTime('24:00', { allow24: true }), '24:00');
  assert.equal(timeToMinutes('09:30'), 570);
  assert.equal(timeToMinutes('24:00'), 1440);
  assert.throws(() => normalizeTime('24:00'), /必须早于 24:00/);
  assert.throws(() => normalizeTime('24:30', { allow24: true }), /只能是 24:00/);
  assert.throws(() => normalizeTime('24:01', { allow24: true }), /只能是 24:00/);
  assert.throws(() => normalizeTime('25:00', { allow24: true }), /必须在/);
  assert.throws(() => normalizeTime('12:60'), /分钟/);
  assert.throws(() => normalizeTime('中午'), /HH:mm/);
  assert.throws(() => normalizeTime(9), /HH:mm/);
});

test('normalizeTimeRange includes full calendar dates, half-open minute boundaries, and rejects empty ranges', () => {
  const wholeDay = normalizeTimeRange({ date: '2026-12-19', startTime: '00:00', endTime: '24:00' });
  assert.deepEqual(wholeDay, { date: '2026-12-19', startTime: '00:00', endTime: '24:00', startMinutes: 0, endMinutes: 1440 });
  const morning = normalizeTimeRange({ date: '2026-12-19', startTime: '9:30', endTime: '18:45' });
  assert.equal(morning.startTime, '09:30');
  assert.equal(morning.endTime, '18:45');
  assert.equal(describeRange(morning), '2026-12-19 09:30–18:45');
  assert.equal(normalizeTimeRange({ date: '2026-12-19' }).startTime, '00:00');
  assert.equal(normalizeTimeRange({ date: '2026-12-19' }).endTime, '24:00');
  assert.throws(() => normalizeTimeRange({ date: '2026-12-19', startTime: '09:30', endTime: '09:30' }), /必须晚于开始时间/);
  assert.throws(() => normalizeTimeRange({ date: '2026-12-19', startTime: '12:00', endTime: '09:00' }), /必须晚于开始时间/);
  assert.throws(() => normalizeTimeRange({ date: '2026-02-30', startTime: '00:00', endTime: '24:00' }), /不是有效日期/);
});

test('buildMoectBounds emits explicit +08:00 inclusive bounds covering exactly the selected period', () => {
  assert.deepEqual(buildMoectBounds({
    date: '2026-12-19', startMinutes: 0, endMinutes: 1440,
  }), { start: '2026-12-19T00:00:00+08:00', end: '2026-12-19T23:59:59+08:00' });
  assert.deepEqual(buildMoectBounds({
    date: '2026-12-19', startMinutes: 9 * 60 + 30, endMinutes: 18 * 60 + 45,
  }), { start: '2026-12-19T09:30:00+08:00', end: '2026-12-19T18:44:59+08:00' });
  assert.deepEqual(buildMoectBounds({
    date: '2026-12-01', startMinutes: 0, endMinutes: 1,
  }), { start: '2026-12-01T00:00:00+08:00', end: '2026-12-01T00:00:59+08:00' });
  assert.deepEqual(buildMoectBounds({
    date: '2026-12-31', startMinutes: 23 * 60 + 59, endMinutes: 1440,
  }), { start: '2026-12-31T23:59:00+08:00', end: '2026-12-31T23:59:59+08:00' });
  assert.deepEqual(buildMoectBounds({
    date: '2026-02-28', startMinutes: 22 * 60, endMinutes: 1440,
  }), { start: '2026-02-28T22:00:00+08:00', end: '2026-02-28T23:59:59+08:00' });
});
