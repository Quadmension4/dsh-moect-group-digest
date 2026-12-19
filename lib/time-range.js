import { validateDate } from './moect-sync.js';

export const DEFAULT_START_TIME = '00:00';
export const DEFAULT_END_TIME = '24:00';

function pad2(value) {
  return String(value).padStart(2, '0');
}

/**
 * Normalize a wall-clock time to HH:mm. Minute precision is supported; only
 * an exclusive end boundary may be 24:00 (the end of the selected day).
 */
export function normalizeTime(value, { allow24 = false, label = '时间' } = {}) {
  if (typeof value !== 'string') {
    throw new Error(`${label}必须是 HH:mm 格式的文本，例如 09:30`);
  }
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) {
    throw new Error(`${label}必须是 HH:mm 格式，例如 09:30${allow24 ? ' 或 24:00' : ''}`);
  }
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (minute > 59) throw new Error(`${label}的分钟必须在 00–59 之间`);
  if (hour === 24) {
    if (!allow24) throw new Error(`${label}必须早于 24:00`);
    if (minute !== 0) throw new Error(`${label}只能是 24:00，不能带分钟`);
    return '24:00';
  }
  if (hour > 23) throw new Error(`${label}必须在 00:00–23:59 之间${allow24 ? '（或正好 24:00）' : ''}`);
  return `${pad2(hour)}:${pad2(minute)}`;
}

export function timeToMinutes(value) {
  if (value === '24:00') return 24 * 60;
  const [hour, minute] = value.split(':').map(Number);
  return hour * 60 + minute;
}

/**
 * Resolve a Beijing-time date and a half-open interval [startTime, endTime).
 * Both endpoints have minute precision; endTime may be 24:00 for midnight at
 * the end of the selected day.
 */
export function normalizeTimeRange({ date, startTime, endTime }) {
  const validDate = validateDate(date);
  const start = normalizeTime(startTime ?? DEFAULT_START_TIME, { allow24: false, label: '开始时间' });
  const end = normalizeTime(endTime ?? DEFAULT_END_TIME, { allow24: true, label: '结束时间' });
  const startMinutes = timeToMinutes(start);
  const endMinutes = toMinutesAllow24(end);
  if (endMinutes <= startMinutes) {
    throw new Error(`结束时间（${end}）必须晚于开始时间（${start}）`);
  }
  return { date: validDate, startTime: start, endTime: end, startMinutes, endMinutes };
}

function toMinutesAllow24(value) {
  if (value === '24:00') return 24 * 60;
  const [hour, minute] = value.split(':').map(Number);
  return hour * 60 + minute;
}

/**
 * Format a Beijing wall-clock instant as ISO 8601 with an explicit +08:00
 * offset. `minutes` may be 1440 to address midnight at the end of the day.
 */
export function formatBeijingDateTime(date, minutes, seconds = 0) {
  const [year, month, day] = date.split('-').map(Number);
  const instant = new Date(Date.UTC(year, month - 1, day, 0, 0, minutes * 60 + seconds));
  const datePart = `${instant.getUTCFullYear()}-${pad2(instant.getUTCMonth() + 1)}-${pad2(instant.getUTCDate())}`;
  const timePart = `${pad2(instant.getUTCHours())}:${pad2(instant.getUTCMinutes())}:${pad2(instant.getUTCSeconds())}`;
  return `${datePart}T${timePart}+08:00`;
}

/**
 * Moect's start/end filters are inclusive at second precision. Convert the
 * half-open minute interval into [start:00, end - 1 second].
 */
export function buildMoectBounds(range) {
  return {
    start: formatBeijingDateTime(range.date, range.startMinutes),
    end: formatBeijingDateTime(range.date, range.endMinutes, -1),
  };
}

export function describeRange(range) {
  return `${range.date} ${range.startTime}–${range.endTime}`;
}
