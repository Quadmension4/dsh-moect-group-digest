/**
 * Pure helpers for the plugin's read scope and the MoectMCP `--session`
 * allow-list. Keeping these transformations here makes it easy to verify that
 * a message read never launches with an empty (unrestricted) allow-list.
 */

export const REVOKED_SESSION_ID = 'dsh-moect-digest:no-authorized-session';

/** Normalize the plugin config / picker payload into unique non-empty IDs. */
export function normalizeAllowedSessionIds(input) {
  if (input === undefined || input === null) return [];
  let values;
  if (typeof input === 'string') {
    values = input.split(/[\n,，]+/);
  } else if (Array.isArray(input)) {
    values = input;
  } else {
    throw new Error('allowedSessionIds 必须是会话 ID 数组，或每行一个 / 逗号分隔的文本');
  }
  const seen = new Set();
  for (const value of values) {
    if (typeof value !== 'string') throw new Error('allowedSessionIds 中的每一项都必须是文本');
    const id = value.trim();
    if (!id) continue;
    if (id.length > 256) throw new Error('allowedSessionIds 中的会话 ID 过长');
    seen.add(id);
  }
  return [...seen];
}

/** Read every conversation ID already listed in a MoectMCP args array. */
export function readMoectSessionArgs(args) {
  const ids = [];
  if (!Array.isArray(args)) return ids;
  for (let index = 0; index < args.length; index += 1) {
    const token = args[index];
    if (token === '--session') {
      const value = args[index + 1];
      if (typeof value === 'string' && value.trim()) ids.push(value.trim());
      index += 1;
    } else if (typeof token === 'string' && token.startsWith('--session=')) {
      const value = token.slice('--session='.length).trim();
      if (value) ids.push(value);
    }
  }
  return [...new Set(ids)];
}

/**
 * Return a copy of MoectMCP's argv with all previous `--session` flags
 * replaced by exactly `allowedSessionIds` (one repeated flag per ID).
 * Every unrelated argument (for example `--data-dir`) is preserved in order.
 */
export function replaceMoectSessionArgs(args, allowedSessionIds) {
  const ids = normalizeAllowedSessionIds(allowedSessionIds);
  if (ids.length === 0) {
    throw new Error('Moect MCP 的 --session 白名单不能为空：对 MoectMCP 来说空参数等于放开全部会话');
  }
  if (args !== undefined && args !== null && !Array.isArray(args)) {
    throw new Error('Moect MCP 的 args 不是普通字符串数组，无法自动修改读取范围');
  }
  const source = args ?? [];
  const kept = [];
  for (let index = 0; index < source.length; index += 1) {
    const token = source[index];
    if (typeof token !== 'string') {
      throw new Error('Moect MCP 的 args 含有非字符串参数，无法自动修改读取范围');
    }
    if (token === '--session') {
      if (index + 1 >= source.length || typeof source[index + 1] !== 'string') {
        throw new Error('Moect MCP 的 args 里有不完整的 --session 参数');
      }
      index += 1;
      continue;
    }
    if (token.startsWith('--session=')) continue;
    kept.push(token);
  }
  for (const id of ids) kept.push('--session', id);
  return kept;
}

export function sameStringArray(left, right) {
  return Array.isArray(left) && Array.isArray(right)
    && left.length === right.length && left.every((value, index) => value === right[index]);
}

