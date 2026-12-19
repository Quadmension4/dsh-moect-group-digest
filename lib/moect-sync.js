import { spawn } from 'node:child_process';
import { existsSync, promises as fs } from 'node:fs';
import path from 'node:path';

const WINDOWS_POWERSHELL = path.join(
  process.env.SystemRoot || 'C:\\Windows',
  'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe',
);

export function abortError() {
  const error = new Error('操作已取消');
  error.name = 'AbortError';
  return error;
}

export function delay(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(abortError());
    const done = () => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    };
    const timer = setTimeout(done, ms);
    timer.unref?.();
    const onAbort = () => {
      clearTimeout(timer);
      reject(abortError());
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export function todayInShanghai(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now);
  const get = (type) => parts.find((part) => part.type === type)?.value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export function validateDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new Error('date 必须是 YYYY-MM-DD 格式，例如 2026-12-19');
  }
  const [year, month, day] = value.split('-').map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (parsed.getUTCFullYear() !== year || parsed.getUTCMonth() !== month - 1 || parsed.getUTCDate() !== day) {
    throw new Error(`date 不是有效日期：${value}`);
  }
  return value;
}

function runFile(file, args, { timeoutMs = 20000, signal, env } = {}) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(abortError());
    const child = spawn(file, args, {
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
      env: env ? { ...process.env, ...env } : process.env,
    });
    let stdout = '';
    let stderr = '';
    let settled = false;
    const finish = (error, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      if (error) reject(error); else resolve(value);
    };
    const onAbort = () => {
      try { child.kill(); } catch { /* already gone */ }
      finish(abortError());
    };
    const timer = setTimeout(() => {
      try { child.kill(); } catch { /* already gone */ }
      finish(new Error(`子进程超时（${timeoutMs} ms）`));
    }, timeoutMs);
    timer.unref?.();
    signal?.addEventListener('abort', onAbort, { once: true });
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk) => { stdout = (stdout + chunk).slice(-200000); });
    child.stderr.on('data', (chunk) => { stderr = (stderr + chunk).slice(-20000); });
    child.on('error', (error) => finish(new Error(`无法启动 ${path.basename(file)}：${error.message}`)));
    child.on('close', (code) => {
      if (code !== 0) {
        const detail = (stderr || stdout).trim().split(/\r?\n/).slice(-4).join(' ').slice(0, 1200);
        finish(new Error(`${path.basename(file)} 退出码 ${code}${detail ? `：${detail}` : ''}`));
      } else {
        finish(undefined, { stdout, stderr });
      }
    });
  });
}

export class MoectSyncError extends Error {
  constructor(message, code = 'moect_sync_failed') {
    super(message);
    this.name = 'MoectSyncError';
    this.code = code;
  }
}

/**
 * Normalize the login phase reported by window-automation.ps1. Older cached
 * probe results without wechatLoginState are still classified safely: only an
 * explicit direct-login prompt can authorize a click.
 */
export function wechatLoginStateOf(state) {
  if (typeof state?.wechatLoginState === 'string') return state.wechatLoginState;
  if (state?.wechatAlreadyLoggedInNotice) return 'notice';
  if (state?.wechatReady) return 'ready';
  if (state?.wechatAutoLogin) return 'auto_login';
  if (state?.wechatEntering) return 'entering';
  if (state?.wechatQrLogin) return 'qr_login';
  return state?.wechatWindow ? 'needs_user' : 'absent';
}

/**
 * Wait for WeChat's main window, using only the direct confirmation path.
 *
 * The action callback may only press two user-visible controls: the
 * "进入微信" button shown on the direct-login screen, and the "我知道了"
 * notice when the account is already logged in. It is called once for a
 * direct-login prompt. QR-code and phone-verification screens are reported as
 * errors and never clicked or driven by this plugin.
 */
export async function ensureWechatLogin({
  initialState,
  probe,
  act,
  timeoutMs = 30000,
  pollMs = 650,
  wait = delay,
  now = Date.now,
  signal,
}) {
  const deadline = now() + timeoutMs;
  let state = initialState;
  let clickedLogin = false;
  let dismissedNotices = 0;
  let lastActionFailure = '';

  for (;;) {
    if (signal?.aborted) throw abortError();
    if (state === undefined || state === null) state = await probe(signal);
    const kind = wechatLoginStateOf(state);
    if (kind === 'ready') return state;

    if (kind === 'notice') {
      if (dismissedNotices >= 3) {
        throw new MoectSyncError('微信的「该账号已登录」提示没有消失。请在微信窗口中手动点「我知道了」后再试。', 'wechat_login_notice_stuck');
      }
      const result = await act(signal);
      if (result?.ok && result.action === 'dismissed_notice') {
        dismissedNotices += 1;
        lastActionFailure = '';
      } else {
        lastActionFailure = String(result?.action || 'dismissed_notice_failed');
      }
      state = null;
    } else if (kind === 'auto_login') {
      if (!clickedLogin) {
        const result = await act(signal);
        if (result?.ok && result.action === 'clicked_enter_wechat') {
          clickedLogin = true;
          lastActionFailure = '';
        } else {
          lastActionFailure = String(result?.action || 'clicked_enter_wechat_failed');
        }
        state = null;
      }
      // After one click, only wait. Never repeat clicks on a verification
      // screen or on a slow confirmation that may now need the phone.
    } else if (kind === 'qr_login') {
      throw new MoectSyncError('微信当前需要扫码登录。插件只会自动点击可直接进入的「进入微信」，不会代为扫码或完成手机验证；请先在微信窗口完成登录后再试。', 'wechat_login_required');
    }
    // 'entering', 'needs_user' and 'absent' are transient while WeChat starts
    // or after a click. Keep observing until the main window or timeout.

    if (now() >= deadline) {
      const seconds = Math.max(1, Math.round(timeoutMs / 1000));
      if (clickedLogin) {
        throw new MoectSyncError(`已点击微信的「进入微信」，但 ${seconds} 秒内没有进入主界面。微信可能需要手机确认或其他验证；请在微信中完成登录后再试。`, 'wechat_login_not_completed');
      }
      if (kind === 'auto_login' && lastActionFailure) {
        throw new MoectSyncError(`无法自动点击微信的「进入微信」：${lastActionFailure}。请手动点击「进入微信」后再试。`, 'wechat_login_click_failed');
      }
      throw new MoectSyncError('微信尚未进入主界面。若微信停在登录界面，请先在微信窗口完成扫码或手机确认；插件不会代为验证。', 'wechat_login_required');
    }
    await wait(pollMs, signal);
    state = await probe(signal);
  }
}

export class MoectSyncService {
  constructor(config) {
    this.config = config;
    this.inflight = null;
    this.lastSync = null;
  }

  get scriptPath() {
    return path.join(this.config.pluginRoot, 'scripts', 'window-automation.ps1');
  }

  async #probe(signal) {
    const { stdout } = await runFile(WINDOWS_POWERSHELL, [
      '-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass',
      '-File', this.scriptPath, '-Mode', 'Probe',
    ], { timeoutMs: 15000, signal });
    const line = stdout.split(/\r?\n/).map((value) => value.trim()).filter((value) => value.startsWith('{')).pop();
    if (!line) throw new MoectSyncError('无法检查微信和 Moect 的窗口状态', 'probe_failed');
    try {
      return JSON.parse(line);
    } catch {
      throw new MoectSyncError('窗口状态检测结果无法解析', 'probe_failed');
    }
  }

  async #clickReconnect(signal) {
    const { stdout } = await runFile(WINDOWS_POWERSHELL, [
      '-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass',
      '-File', this.scriptPath, '-Mode', 'Reconnect',
    ], { timeoutMs: 20000, signal });
    const line = stdout.split(/\r?\n/).map((value) => value.trim()).filter((value) => value.startsWith('{')).pop();
    if (!line) throw new MoectSyncError('调用 Moect 刷新按钮失败', 'click_failed');
    try {
      return JSON.parse(line);
    } catch {
      throw new MoectSyncError('Moect 刷新按钮的调用结果无法解析', 'click_failed');
    }
  }

  async #wechatLogin(signal) {
    const { stdout } = await runFile(WINDOWS_POWERSHELL, [
      '-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass',
      '-File', this.scriptPath, '-Mode', 'WechatLogin',
    ], { timeoutMs: 20000, signal });
    const line = stdout.split(/\r?\n/).map((value) => value.trim()).filter((value) => value.startsWith('{')).pop();
    if (!line) throw new MoectSyncError('调用微信登录界面失败', 'wechat_login_action_failed');
    try {
      return JSON.parse(line);
    } catch {
      throw new MoectSyncError('微信登录界面的调用结果无法解析', 'wechat_login_action_failed');
    }
  }

  #launch(exe, label, optionName) {
    if (!exe) {
      throw new MoectSyncError(`尚未配置${label}程序路径。请在插件配置中设置 ${optionName} 为本机可执行文件的完整路径。`, 'app_not_configured');
    }
    if (!existsSync(exe)) throw new MoectSyncError(`找不到${label}程序：${exe}`, 'app_not_found');
    const child = spawn(exe, [], {
      cwd: path.dirname(exe),
      detached: true,
      stdio: 'ignore',
      windowsHide: false,
    });
    child.on('error', () => {});
    child.unref();
  }

  async #waitForWindow(key, label, timeoutMs, signal) {
    const deadline = Date.now() + timeoutMs;
    let state;
    for (;;) {
      if (signal?.aborted) throw abortError();
      state = await this.#probe(signal);
      if (state[key]) return state;
      if (Date.now() >= deadline) {
        throw new MoectSyncError(`${label}窗口在 ${Math.round(timeoutMs / 1000)} 秒内没有出现。请先打开并登录${label}后再试。`, 'app_window_missing');
      }
      await delay(650, signal);
    }
  }

  async ensureWindows(signal) {
    let state = await this.#probe(signal);
    if (!state.wechatWindow) {
      this.#launch(this.config.wechatExe, '微信', 'wechatExe');
      state = await this.#waitForWindow('wechatWindow', '微信', this.config.appStartTimeoutMs, signal);
    }
    state = await ensureWechatLogin({
      initialState: state,
      probe: () => this.#probe(signal),
      act: () => this.#wechatLogin(signal),
      timeoutMs: this.config.appStartTimeoutMs,
      signal,
    });
    if (!state.moectWindow) {
      this.#launch(this.config.moectExe, 'Moect', 'moectExe');
      state = await this.#waitForWindow('moectWindow', 'Moect', this.config.appStartTimeoutMs, signal);
      // Let the WebView finish mounting its toolbar before clicking it.
      await delay(1400, signal);
    }
    return state;
  }

  async #readConfig() {
    let lastError;
    for (let attempt = 0; attempt < 6; attempt += 1) {
      try {
        const text = await fs.readFile(this.config.moectConfigPath, 'utf8');
        return JSON.parse(text.replace(/^\uFEFF/, ''));
      } catch (error) {
        lastError = error;
        await new Promise((resolve) => setTimeout(resolve, 90));
      }
    }
    throw new MoectSyncError(`无法读取 Moect 的本地状态：${lastError?.message ?? '未知错误'}`, 'config_unreadable');
  }

  /** Refresh the Moect snapshot and resolve only after a new snapshot exists. */
  refresh(signal) {
    if (this.inflight) return this.inflight;
    const operation = this.#refresh(signal).finally(() => {
      if (this.inflight === operation) this.inflight = null;
    });
    this.inflight = operation;
    return operation;
  }

  async #refresh(signal) {
    const started = Date.now();
    await this.ensureWindows(signal);
    let config = await this.#readConfig();
    if (!config.library?.root || !config.library?.account_dir) {
      throw new MoectSyncError('Moect 尚未连接微信归档。请先在 Moect 中登录微信并完成首次连接，然后再试。', 'not_connected');
    }
    const previousRoot = config.library.root;
    const seen = new Set((config.tasks ?? []).map((task) => task.id));
    let targetId = (config.tasks ?? []).find((task) => task.kind === 'connect' && ['queued', 'running'].includes(task.status))?.id ?? null;
    let clickDiagnostics = '';

    if (!targetId) {
      let startedHere = false;
      for (let attempt = 0; attempt < 2 && !startedHere; attempt += 1) {
        if (signal?.aborted) throw abortError();
        const clicked = await this.#clickReconnect(signal);
        clickDiagnostics = `${clicked.details ?? ''}`.trim();
        if (!clicked.ok || !clickDiagnostics.includes('clicked=True')) {
          await delay(500, signal);
          continue;
        }
        // The renderer first has to receive the click and its bridge has to create the job.
        const discoveryDeadline = Date.now() + 5500;
        while (Date.now() < discoveryDeadline) {
          config = await this.#readConfig();
          const fresh = (config.tasks ?? []).find((task) => task.kind === 'connect' && !seen.has(task.id));
          if (fresh) {
            targetId = fresh.id;
            startedHere = true;
            break;
          }
          await delay(250, signal);
        }
      }
      if (!targetId) {
        const diagnostic = clickDiagnostics || '没有可用的点击诊断';
        if (clickDiagnostics.includes('moved=False')) {
          throw new MoectSyncError(`无法自动操作 Moect：Windows 拒绝了鼠标控制（${diagnostic}）。请确认 Moect 没有被最小化或挡住，然后再试。`, 'mouse_unavailable');
        }
        throw new MoectSyncError(`Moect 没有开始同步。可能是微信尚未登录、Moect 正在执行其他任务，或界面没有响应（${diagnostic}）。`, 'sync_not_started');
      }
    }

    const deadline = Date.now() + this.config.syncTimeoutMs;
    let last;
    for (;;) {
      if (signal?.aborted) throw abortError();
      config = await this.#readConfig();
      const task = (config.tasks ?? []).find((candidate) => candidate.id === targetId);
      if (task) {
        last = task;
        if (task.status === 'completed') {
          const root = config.library?.root;
          if (!root || root === previousRoot) {
            throw new MoectSyncError('Moect 报告同步完成，但没有生成新的快照。请检查 Moect 的状态后重试。', 'snapshot_not_replaced');
          }
          if (!existsSync(root)) {
            throw new MoectSyncError('Moect 报告同步完成，但新快照目录不存在。请检查存储位置是否可访问。', 'snapshot_missing');
          }
          const result = {
            snapshotRoot: root,
            importedAt: config.library.imported_at ?? '',
            finishedAt: task.finished_at ? new Date(task.finished_at).toISOString() : new Date().toISOString(),
            detail: task.detail ?? '',
            jobId: targetId,
            elapsedMs: Date.now() - started,
          };
          this.lastSync = { ...result, at: Date.now(), date: todayInShanghai() };
          return result;
        }
        if (['failed', 'cancelled', 'interrupted'].includes(task.status)) {
          const reason = typeof task.detail === 'string' && task.detail.trim() ? task.detail.trim() : task.status;
          throw new MoectSyncError(`Moect 同步未完成：${reason}`, 'sync_failed');
        }
      }
      if (Date.now() >= deadline) {
        const state = last ? `，最后状态：${last.status ?? '无'} ${last.progress ?? ''}` : '';
        throw new MoectSyncError(`等待 Moect 同步超时（${Math.round(this.config.syncTimeoutMs / 1000)} 秒${state}）。可稍后重试。`, 'sync_timeout');
      }
      await delay(250, signal);
    }
  }
}
