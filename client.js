window.__ModuleLoader__.load({
  id: 'dsh-moect-group-digest',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    let createPortal = typeof React.createPortal === 'function' ? React.createPortal : undefined;
    if (!createPortal) {
      try {
        const ReactDOM = require('react-dom');
        if (ReactDOM && typeof ReactDOM.createPortal === 'function') createPortal = ReactDOM.createPortal;
      } catch {
        // The desktop module table normally provides react-dom; keep a safe fallback.
      }
    }
    const NS = 'moectGroupDigest';
    const STUCK_MS = 15 * 60 * 1000;
    const START_GRACE_MS = 30 * 1000;
    const API_BASE = resolveApiBase();
    const CATEGORY_KEYS = {
      group: 'categoryGroup',
      friend: 'categoryFriend',
      official: 'categoryOfficial',
      other: 'categoryOther',
    };
    const FILTERS = [
      ['all', 'filterAll'],
      ['group', 'filterGroup'],
      ['friend', 'filterFriend'],
      ['official', 'filterOfficial'],
      ['other', 'filterOther'],
    ];
    const START_HOURS = Array.from({ length: 24 }, (_, index) => index);
    const END_HOURS = Array.from({ length: 25 }, (_, index) => index);
    const MINUTES = Array.from({ length: 60 }, (_, index) => index);

    const ZH = {
      button: '会话时段总结',
      hint: '打开选择器，自定义完整年月日和起止时刻（北京时间，精确到分钟），再从 Moect 当前快照中选择一个群聊或好友会话，只总结所选时段。打开应用时会短暂移动鼠标点击刷新；微信停在可直接确认的「进入微信」界面时会自动点一次，扫码或手机验证不会代办。',
      working: '正在同步…',
      workingHint: '正在打开微信和 Moect，等待新快照生成；完成后会把所选会话的总结交给助手。',
      pending: '已提交，等待助手…',
      pendingHint: '总结请求已提交，正在等待助手开始处理。',
      queued: '已排队，等待助手…',
      queuedHint: '当前会话正忙，总结请求已排队；助手会接着处理。',
      generating: '生成中…',
      generatingHint: '助手正在读取「{name}」在 {range}（北京时间）的聊天并生成总结。',
      generatingHintGeneric: '助手正在读取所选会话在所选日期与时段的聊天并生成总结。',
      retry: '重试总结',
      retryHint: '点击重试。上次没有完成：{message}',
      dismiss: '关闭错误提示',
      requestFailed: '请求没有送到助手：{message}',
      commandFailed: '总结请求没有启动。',
      unknownCommand: '没有找到会话总结命令，请确认插件仍然启用。',
      announceWorking: '正在同步微信与 Moect 的最新快照。',
      announcePending: '总结请求已提交，正在等待助手。',
      announceQueued: '当前会话正忙，总结请求已排队。',
      announceGenerating: '助手正在生成所选会话的时段总结。',
      pickerTitle: '选择要总结的日期、时段和会话',
      pickerSubtitle: '先设置完整的年月日和起止时刻，再点选一个会话；会刷新 Moect 最新快照并只总结所选时段。',
      rangeTitle: '日期与时间段',
      rangeTimezone: '北京时间',
      rangeDate: '日期',
      rangeStart: '开始',
      rangeEnd: '结束（不含）',
      rangeStartHour: '开始小时',
      rangeStartMinute: '开始分钟',
      rangeEndHour: '结束小时',
      rangeEndMinute: '结束分钟',
      rangeAllDay: '全天',
      rangeAllDayTitle: '恢复为所选日期的 00:00–24:00',
      rangeBoundaryHint: '包含开始时刻，不包含结束时刻。例如 00:00–24:00 是全天；09:30–18:45 读取 09:30:00 至 18:44:59。',
      rangeInvalidDate: '请选择有效的年月日。',
      rangeEmpty: '结束时间必须晚于开始时间。',
      searchLabel: '搜索会话',
      searchPlaceholder: '按名称或会话 ID 搜索',
      refresh: '刷新',
      refreshTitle: '重新读取 Moect 的会话列表',
      loading: '正在读取会话列表…',
      loadingHint: '正在通过 Moect 的只读 MCP 查询当前快照中的会话名称，不会读取聊天内容。',
      noResults: '没有符合条件的会话',
      noAllowed: '当前读取范围内没有可选会话',
      loadFailed: '无法读取会话列表：{message}',
      retryLoad: '重试',
      current: '当前授权',
      choose: '总结',
      categoryGroup: '群聊',
      categoryFriend: '好友单聊',
      categoryOfficial: '公众号',
      categoryOther: '其他会话',
      lastActivity: '最近消息 {time}',
      scopeAll: '全部会话',
      scopeRestricted: '指定 {count} 个会话',
      scopeButton: '修改读取范围…',
      scopeButtonTitle: '修改允许选择的会话范围',
      scopeReadonlyHint: '当前环境不支持在界面保存范围，请手动编辑插件配置中的 allowedSessionIds。',
      scopeTitle: '可选择的读取范围',
      scopeExplain: '默认可从任意会话中选一个。勾选指定会话后，选择器和读取权限都只允许这些会话；每次仍然只读取你最后点选的那一个。若当前授权不在新范围内，会同时撤销它。不勾选任何会话表示允许任意会话。',
      scopeWillRevoke: '保存后将撤销「{name}」的当前授权，并同步撤销 Moect MCP 的读取权限。',
      scopeWillRevokeLocal: '保存后将撤销「{name}」的当前授权。',
      scopeWillWiden: '保存后将允许任意会话被选择；每次仍只授权你最后点选的那一个会话。',
      scopeUnrestricted: '允许任意会话（不限制）',
      scopeSelectedCount: '已指定 {count} 个会话',
      clearScope: '清除勾选（允许任意会话）',
      saveScope: '保存范围',
      saving: '正在保存…',
      cancel: '取消',
      scopeSaved: '读取范围已保存。',
      scopeSavedRevoked: '读取范围已保存；原当前授权已撤销。',
      scopeSaveFailed: '保存读取范围失败：{message}',
      scopeSaveFailedRevoked: '读取范围没有保存：{message} 当前授权已撤销，请重新选择会话。',
      revoke: '撤销授权',
      revoking: '正在撤销…',
      revoked: '已撤销当前会话的读取授权。',
      revokeFailed: '撤销授权失败：{message}',
      activeLabel: '当前授权：',
      activeReadOnly: '仅该会话可读',
      permissionSynced: '已同步限制 Moect MCP',
      permissionLocal: '仅本插件受限',
      selectFailed: '未能选择该会话：{message}',
      filterAll: '全部',
      filterGroup: '群聊',
      filterFriend: '好友',
      filterOfficial: '公众号',
      filterOther: '其他',
      filterGroupLabel: '按类别筛选会话',
      scopeLabel: '读取范围：{value}',
      close: '关闭会话选择器',
      startTimeout: '总结请求已提交，但助手在 30 秒内没有开始处理，可能已被清除。请点击重试重新选择时段和会话。',
      submittedTimeout: '等待助手完成总结已超过 15 分钟，按钮已恢复。请先查看对话，确认是否仍在生成，再决定是否重新选择时段和会话。',
    };
    const EN = {
      button: 'Chat time-range digest',
      hint: 'Choose a full calendar date and Beijing-time start/end moments (minute precision), then a group or direct chat from Moect’s current snapshot. Only that period is summarized. The apps briefly take the foreground to click refresh; a direct “Enter WeChat” confirmation is clicked once, while QR or phone verification is left to you.',
      working: 'Syncing…',
      workingHint: 'Opening WeChat and Moect and waiting for a fresh snapshot; the digest request will then go to the assistant for your selected conversation.',
      pending: 'Submitted, waiting…',
      pendingHint: 'The digest request was accepted and is waiting for the assistant to start.',
      queued: 'Queued, waiting…',
      queuedHint: 'This conversation is busy, so the digest request is queued for the assistant next.',
      generating: 'Summarizing…',
      generatingHint: 'The assistant is reading “{name}” from {range} (Beijing time) and writing the summary.',
      generatingHintGeneric: 'The assistant is reading messages from the selected conversation in the chosen date and time range and writing the summary.',
      retry: 'Retry digest',
      retryHint: 'Click to retry. Last attempt did not finish: {message}',
      dismiss: 'Dismiss error',
      requestFailed: 'The digest request could not reach the assistant: {message}',
      commandFailed: 'The digest request did not start.',
      unknownCommand: 'The chat digest command was not found. Make sure the plugin is still enabled.',
      announceWorking: 'Syncing a fresh message snapshot from WeChat and Moect.',
      announcePending: 'The digest request was submitted and is waiting for the assistant.',
      announceQueued: 'This conversation is busy, so the digest request is queued.',
      announceGenerating: 'The assistant is generating a time-range summary for the selected conversation.',
      pickerTitle: 'Choose a date, time range, and conversation',
      pickerSubtitle: 'Set a full calendar date and start/end moments first, then click a conversation. Moect is refreshed and only that period is summarized.',
      rangeTitle: 'Date and time range',
      rangeTimezone: 'Beijing time',
      rangeDate: 'Date',
      rangeStart: 'Start',
      rangeEnd: 'End (excluded)',
      rangeStartHour: 'Start hour',
      rangeStartMinute: 'Start minute',
      rangeEndHour: 'End hour',
      rangeEndMinute: 'End minute',
      rangeAllDay: 'Full day',
      rangeAllDayTitle: 'Reset to 00:00–24:00 on the selected date',
      rangeBoundaryHint: 'Includes the start moment and excludes the end moment. For example, 00:00–24:00 is the whole day; 09:30–18:45 reads 09:30:00 through 18:44:59.',
      rangeInvalidDate: 'Choose a valid calendar date.',
      rangeEmpty: 'The end time must be later than the start time.',
      searchLabel: 'Search conversations',
      searchPlaceholder: 'Search by name or conversation ID',
      refresh: 'Refresh',
      refreshTitle: 'Read the conversation list from Moect again',
      loading: 'Loading conversations…',
      loadingHint: 'Asking Moect’s read-only MCP for conversation titles in the current snapshot. Chat messages are not read.',
      noResults: 'No conversations match these filters',
      noAllowed: 'No conversations are selectable in the configured scope',
      loadFailed: 'Could not load conversations: {message}',
      retryLoad: 'Try again',
      current: 'Authorized',
      choose: 'Summarize',
      categoryGroup: 'Group',
      categoryFriend: 'Direct',
      categoryOfficial: 'Official',
      categoryOther: 'Other',
      lastActivity: 'Last message {time}',
      scopeAll: 'all conversations',
      scopeRestricted: '{count} selected',
      scopeButton: 'Change read scope…',
      scopeButtonTitle: 'Change which conversations may be selected',
      scopeReadonlyHint: 'This environment cannot save the scope here. Edit allowedSessionIds in the plugin configuration.',
      scopeTitle: 'Selectable read scope',
      scopeExplain: 'By default any conversation may be chosen. If you tick specific conversations, only those may be selected or authorized. Each selection still reads only the one conversation you click. If the currently authorized conversation is removed from the new scope, its grant is revoked too. Ticking nothing allows any conversation.',
      scopeWillRevoke: 'Saving will revoke the current authorization for “{name}” and also remove its read access from Moect MCP.',
      scopeWillRevokeLocal: 'Saving will revoke the current authorization for “{name}”.',
      scopeWillWiden: 'Saving will allow any conversation to be chosen. Each selection will still authorize only the single conversation you click.',
      scopeUnrestricted: 'Any conversation (no restriction)',
      scopeSelectedCount: '{count} selected',
      clearScope: 'Clear ticks (allow any conversation)',
      saveScope: 'Save scope',
      saving: 'Saving…',
      cancel: 'Cancel',
      scopeSaved: 'Read scope saved.',
      scopeSavedRevoked: 'Read scope saved; the previous authorization was revoked.',
      scopeSaveFailed: 'Could not save the read scope: {message}',
      scopeSaveFailedRevoked: 'The read scope was not saved: {message} The current authorization was revoked; choose a conversation again.',
      revoke: 'Revoke',
      revoking: 'Revoking…',
      revoked: 'The current conversation authorization was revoked.',
      revokeFailed: 'Could not revoke authorization: {message}',
      activeLabel: 'Authorized now:',
      activeReadOnly: 'Only this conversation is readable',
      permissionSynced: 'Moect MCP access synced',
      permissionLocal: 'this plugin only',
      selectFailed: 'Could not select this conversation: {message}',
      filterAll: 'All',
      filterGroup: 'Groups',
      filterFriend: 'Direct',
      filterOfficial: 'Official',
      filterOther: 'Other',
      filterGroupLabel: 'Filter conversations by category',
      scopeLabel: 'Read scope: {value}',
      close: 'Close conversation picker',
      startTimeout: 'The digest request was submitted, but the assistant did not start within 30 seconds and the request may have been cleared. Click retry to choose the period and conversation again.',
      submittedTimeout: 'Waited more than 15 minutes for the assistant to finish. The button is available again. Check the conversation to see whether the summary is still being generated before choosing a period again.',
    };

    function resolveApiBase() {
      try {
        const url = new URL('moect-group-digest/api', document.baseURI);
        return url.pathname.replace(/\/+$/, '');
      } catch {
        return '/moect-group-digest/api';
      }
    }

    async function postApi(path, body) {
      let response;
      try {
        response = await fetch(API_BASE + path, {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'content-type': 'application/json', accept: 'application/json' },
          body: JSON.stringify(body || {}),
        });
      } catch (error) {
        throw new Error(String(error?.message || error));
      }
      let data;
      try {
        data = await response.json();
      } catch {
        throw new Error(`HTTP ${response.status}`);
      }
      if (!data || data.ok !== true) {
        const error = new Error(String(data?.error?.message || `HTTP ${response.status}`));
        if (data?.error?.revoked === true) error.revoked = true;
        throw error;
      }
      return data.result;
    }

    function toCategory(category) {
      return Object.prototype.hasOwnProperty.call(CATEGORY_KEYS, category) ? category : 'other';
    }

    function formatTime(value) {
      if (typeof value !== 'string') return '';
      const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(value);
      return match ? `${match[1]} ${match[2]}` : value.slice(0, 32);
    }

    function padTwo(value) {
      return String(value).padStart(2, '0');
    }

    function todayInBeijing(now = new Date()) {
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
      }).formatToParts(now);
      const get = (type) => parts.find((part) => part.type === type)?.value;
      return `${get('year')}-${get('month')}-${get('day')}`;
    }

    function isValidCalendarDate(value) {
      if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
      const [year, month, day] = value.split('-').map(Number);
      const parsed = new Date(Date.UTC(year, month - 1, day));
      return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day;
    }

    function resolveRangeDraft(date, startHour, startMinute, endHour, endMinute) {
      if (!isValidCalendarDate(date)) return { ok: false, error: 'date' };
      const start = startHour * 60 + startMinute;
      const end = endHour * 60 + endMinute;
      if (!(end > start) || endHour === 24 && endMinute !== 0) return { ok: false, error: 'order' };
      const startTime = `${padTwo(startHour)}:${padTwo(startMinute)}`;
      const endTime = `${padTwo(endHour)}:${padTwo(endMinute)}`;
      return {
        ok: true,
        date,
        startTime,
        endTime,
        label: `${date} ${startTime}–${endTime}`,
      };
    }

    function initialOf(name) {
      const text = String(name || '').trim();
      return text ? Array.from(text)[0] : '?';
    }

    const CSS = [
      '.mgd-seat{display:inline-flex;align-items:center;gap:5px;flex:0 1 auto;min-width:0;max-width:220px;height:28px;padding:0 8px;border:0;border-radius:8px;background:transparent;color:var(--dsw-alias-label-secondary);font-family:inherit;font-size:13px;line-height:20px;font-weight:500;white-space:nowrap;cursor:pointer;transition:background-color .12s ease,color .12s ease}',
      '@media(hover:hover){.mgd-seat:hover:not([aria-disabled="true"]){background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}}',
      '.mgd-seat:focus-visible{outline:none;box-shadow:0 0 0 2px var(--dsw-alias-brand-primary)}',
      '.mgd-seat[aria-disabled="true"]{cursor:default;opacity:.72}',
      '.mgd-seat[data-state="error"]{color:var(--dsw-alias-state-error-primary)}',
      '.mgd-icon{display:block;flex:none}',
      '.mgd-label{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.mgd-elapsed{flex:none;font-size:12px;font-weight:400;font-variant-numeric:tabular-nums;opacity:.78}',
      '.mgd-spinner{display:block;flex:none;width:14px;height:14px;box-sizing:border-box;border-radius:50%;border:1.5px solid currentColor;border-right-color:transparent;animation:mgd-spin .8s linear infinite}',
      '@keyframes mgd-spin{to{transform:rotate(360deg)}}',
      '@media(prefers-reduced-motion:reduce){.mgd-spinner{animation:mgd-pulse 1.4s ease-in-out infinite}@keyframes mgd-pulse{50%{opacity:.4}}}',
      '.mgd-notice{display:inline-flex;align-items:flex-start;gap:4px;min-width:0;max-width:min(420px,42vw);color:var(--dsw-alias-state-error-primary);font-size:12px;line-height:16px;font-weight:400;white-space:normal}',
      '.mgd-notice-text{display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}',
      '.mgd-dismiss{display:inline-flex;align-items:center;justify-content:center;flex:none;width:20px;height:20px;padding:0;border:0;border-radius:4px;background:transparent;color:var(--dsw-alias-state-error-primary);font:inherit;cursor:pointer}',
      '@media(hover:hover){.mgd-dismiss:hover{background:var(--dsw-alias-bg-layer-2)}}',
      '.mgd-dismiss:focus-visible{outline:none;box-shadow:0 0 0 2px var(--dsw-alias-brand-primary)}',
      '.mgd-sr{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0}',
      '.mgd-overlay{position:fixed;inset:0;z-index:100005;display:flex;align-items:center;justify-content:center;box-sizing:border-box;padding:24px;background:color-mix(in srgb,var(--dsw-alias-bg-base) 58%,transparent)}',
      '.mgd-modal{display:flex;flex-direction:column;width:min(480px,calc(100vw - 32px));max-height:min(720px,calc(100vh - 32px));box-sizing:border-box;overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain;background:var(--dsw-alias-bg-overlay);color:var(--dsw-alias-label-primary);border:1px solid var(--dsw-alias-border-l2);border-radius:14px;box-shadow:0 18px 48px color-mix(in srgb,var(--dsw-alias-bg-base) 62%,transparent);font-family:inherit;font-size:13px;line-height:20px;outline:none}',
      '.mgd-modalHeader{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;padding:18px 20px 6px}',
      '.mgd-modalHeading{min-width:0}',
      '.mgd-modalTitle{margin:0;font-size:16px;line-height:24px;font-weight:600;color:var(--dsw-alias-label-primary)}',
      '.mgd-modalSubtitle{margin:4px 0 0;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px}',
      '.mgd-close{display:inline-flex;align-items:center;justify-content:center;flex:none;width:26px;height:26px;padding:0;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-secondary);font-family:inherit;font-size:18px;line-height:20px;cursor:pointer}',
      '@media(hover:hover){.mgd-close:hover:not(:disabled){background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}}',
      '.mgd-close:disabled{opacity:.45;cursor:default}',
      '.mgd-close:focus-visible{outline:none;box-shadow:0 0 0 2px var(--dsw-alias-brand-primary)}',
      '.mgd-range{margin:8px 20px 0;padding:9px 12px 10px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-1)}',
      '.mgd-rangeHead{display:flex;align-items:center;justify-content:space-between;gap:8px}',
      '.mgd-rangeTitle{min-width:0;color:var(--dsw-alias-label-primary);font-size:12px;font-weight:600;line-height:18px}',
      '.mgd-rangeTimezone{margin-left:5px;color:var(--dsw-alias-label-secondary);font-weight:400}',
      '.mgd-rangeControls{display:flex;align-items:flex-end;flex-wrap:wrap;gap:8px;margin-top:7px}',
      '.mgd-field{display:flex;flex-direction:column;gap:3px;min-width:0;color:var(--dsw-alias-label-secondary);font-size:11px;line-height:16px}',
      '.mgd-dateInput{width:128px;height:32px;box-sizing:border-box;padding:0 7px;border:1px solid var(--dsw-alias-border-l2);border-radius:7px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;line-height:18px;color-scheme:inherit}',
      '.mgd-dateInput:focus-visible{outline:none;border-color:var(--dsw-alias-brand-primary);box-shadow:0 0 0 2px color-mix(in srgb,var(--dsw-alias-brand-primary) 22%,transparent)}',
      '.mgd-dateInput:disabled{opacity:.6}',
      '.mgd-timeSet{display:inline-flex;align-items:center;gap:2px;height:32px;padding:0 3px;box-sizing:border-box;border:1px solid var(--dsw-alias-border-l2);border-radius:7px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary)}',
      '.mgd-timeSet:focus-within{border-color:var(--dsw-alias-brand-primary);box-shadow:0 0 0 2px color-mix(in srgb,var(--dsw-alias-brand-primary) 22%,transparent)}',
      '.mgd-select{height:28px;min-width:41px;padding:0 1px;border:0;border-radius:4px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:20px;font-variant-numeric:tabular-nums;cursor:pointer;outline:none}',
      '.mgd-select:disabled{color:var(--dsw-alias-label-secondary);opacity:.55;cursor:default}',
      '.mgd-timeColon{color:var(--dsw-alias-label-secondary);font-size:12px;line-height:20px;font-weight:500}',
      '.mgd-rangeTo{display:inline-flex;align-items:center;height:32px;color:var(--dsw-alias-label-secondary);font-size:12px}',
      '.mgd-rangeHint{margin:7px 0 0;color:var(--dsw-alias-label-secondary);font-size:11px;line-height:16px}',
      '.mgd-rangeError{margin:6px 0 0;color:var(--dsw-alias-state-error-primary);font-size:11px;line-height:16px}',
      '.mgd-toolbar{display:flex;align-items:center;gap:8px;padding:10px 20px 0}',
      '.mgd-search{flex:1;min-width:0;height:34px;box-sizing:border-box;padding:0 10px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:20px;outline:none}',
      '.mgd-search::placeholder{color:var(--dsw-alias-label-secondary)}',
      '.mgd-search:focus{border-color:var(--dsw-alias-brand-primary);box-shadow:0 0 0 2px color-mix(in srgb,var(--dsw-alias-brand-primary) 22%,transparent)}',
      '.mgd-search:disabled{opacity:.65}',
      '.mgd-smallBtn{display:inline-flex;align-items:center;justify-content:center;gap:5px;flex:none;height:34px;padding:0 11px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;line-height:18px;cursor:pointer;white-space:nowrap}',
      '@media(hover:hover){.mgd-smallBtn:hover:not(:disabled){background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}}',
      '.mgd-smallBtn:disabled{opacity:.55;cursor:default}',
      '.mgd-smallBtn:focus-visible{outline:none;box-shadow:0 0 0 2px var(--dsw-alias-brand-primary)}',
      '.mgd-smallBtn .mgd-spinner{width:12px;height:12px}',
      '.mgd-filters{display:flex;flex-wrap:wrap;gap:4px;padding:8px 20px 0}',
      '.mgd-chip{height:24px;padding:0 9px;border:1px solid transparent;border-radius:999px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;line-height:18px;cursor:pointer}',
      '@media(hover:hover){.mgd-chip:hover:not(:disabled){background:var(--dsw-alias-bg-layer-2)}}',
      '.mgd-chip[data-active="true"]{border-color:var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font-weight:500}',
      '.mgd-chip:disabled{opacity:.55;cursor:default}',
      '.mgd-chip:focus-visible{outline:none;box-shadow:0 0 0 2px var(--dsw-alias-brand-primary)}',
      '.mgd-banner{display:flex;align-items:flex-start;justify-content:space-between;gap:8px;margin:8px 20px 0;padding:7px 10px;border-radius:8px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px;overflow-wrap:anywhere}',
      '.mgd-banner[data-kind="error"]{color:var(--dsw-alias-state-error-primary)}',
      '.mgd-banner[data-kind="warn"]{border:1px solid color-mix(in srgb,var(--dsw-alias-state-warn-primary) 48%,var(--dsw-alias-border-l1));color:var(--dsw-alias-label-primary)}',
      '.mgd-bannerText{min-width:0;flex:1}',
      '.mgd-activeBar{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:8px 20px 0;padding:8px 10px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-1);font-size:12px;line-height:18px}',
      '.mgd-activeText{min-width:0;flex:1}',
      '.mgd-activeTitle{display:flex;align-items:baseline;gap:3px;min-width:0;color:var(--dsw-alias-label-primary);font-weight:500}',
      '.mgd-activeName{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.mgd-activeMeta{margin-top:1px;color:var(--dsw-alias-label-secondary);font-size:11px;line-height:16px}',
      '.mgd-link{flex:none;padding:0;border:0;border-radius:4px;background:transparent;color:var(--dsw-alias-brand-primary);font:inherit;font-size:12px;line-height:18px;cursor:pointer;text-decoration:underline;text-underline-offset:2px}',
      '.mgd-link:hover:not(:disabled){text-decoration-thickness:2px}',
      '.mgd-link:disabled{color:var(--dsw-alias-label-secondary);cursor:default;text-decoration:none;opacity:.7}',
      '.mgd-link:focus-visible{outline:none;box-shadow:0 0 0 2px var(--dsw-alias-brand-primary)}',
      '.mgd-list{display:flex;flex-direction:column;gap:2px;flex:1;min-height:132px;margin:10px 12px 6px;padding:4px;overflow-y:auto;overscroll-behavior:contain;box-sizing:border-box;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-1)}',
      '.mgd-row{display:flex;align-items:center;gap:10px;width:100%;flex:none;box-sizing:border-box;padding:8px 9px;border:0;border-radius:8px;background:transparent;color:inherit;font-family:inherit;font-size:13px;line-height:19px;text-align:left;cursor:pointer}',
      '@media(hover:hover){.mgd-row:hover:not(:disabled){background:var(--dsw-alias-bg-layer-2)}}',
      '.mgd-row:disabled{cursor:default}',
      '.mgd-row:disabled:not([aria-busy="true"]){opacity:.55}',
      '.mgd-row:focus-visible{outline:none;box-shadow:inset 0 0 0 2px var(--dsw-alias-brand-primary)}',
      '.mgd-row[data-active="true"]{background:var(--dsw-alias-bg-layer-2);box-shadow:inset 0 0 0 1px var(--dsw-alias-brand-primary)}',
      '.mgd-avatar{display:inline-flex;align-items:center;justify-content:center;flex:none;width:30px;height:30px;box-sizing:border-box;border-radius:8px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);font-size:12px;line-height:16px;font-weight:600}',
      '.mgd-rowMain{display:flex;flex-direction:column;gap:2px;min-width:0;flex:1}',
      '.mgd-rowTop{display:flex;align-items:center;gap:6px;min-width:0}',
      '.mgd-rowName{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:500;color:var(--dsw-alias-label-primary)}',
      '.mgd-rowMeta{display:flex;align-items:center;gap:6px;min-width:0;color:var(--dsw-alias-label-secondary);font-size:11px;line-height:16px}',
      '.mgd-badge{flex:none;padding:0 5px;border-radius:4px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);font-size:10px;line-height:16px}',
      '.mgd-time{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.mgd-activeMark{display:inline-flex;align-items:center;flex:none;color:var(--dsw-alias-brand-primary);font-size:11px;line-height:16px;white-space:nowrap}',
      '.mgd-rowArrow{flex:none;color:var(--dsw-alias-label-secondary);font-size:12px;opacity:.7}',
      '.mgd-rowArrow.mgd-spinner{width:12px;height:12px;opacity:.85}',
      '.mgd-checkRow{cursor:pointer}',
      '.mgd-checkbox{flex:none;width:15px;height:15px;margin:0;accent-color:var(--dsw-alias-brand-primary);cursor:pointer}',
      '.mgd-checkRow:has(.mgd-checkbox:focus-visible){box-shadow:inset 0 0 0 2px var(--dsw-alias-brand-primary)}',
      '.mgd-state{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:26px 22px;text-align:center;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px}',
      '.mgd-stateTitle{font-size:13px;line-height:20px;color:var(--dsw-alias-label-primary)}',
      '.mgd-state[data-kind="error"] .mgd-stateTitle{color:var(--dsw-alias-state-error-primary)}',
      '.mgd-stateText{max-width:320px}',
      '.mgd-btn{display:inline-flex;align-items:center;justify-content:center;gap:5px;flex:none;height:32px;padding:0 14px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:transparent;color:var(--dsw-alias-label-primary);font-family:inherit;font-size:12px;line-height:18px;font-weight:500;cursor:pointer;white-space:nowrap}',
      '@media(hover:hover){.mgd-btn:hover:not(:disabled){background:var(--dsw-alias-bg-layer-2)}}',
      '.mgd-btn:disabled{opacity:.55;cursor:default}',
      '.mgd-btn:focus-visible{outline:none;box-shadow:0 0 0 2px var(--dsw-alias-brand-primary)}',
      '.mgd-btnPrimary{border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-brand-primary)}',
      '.mgd-btn .mgd-spinner{width:12px;height:12px}',
      '.mgd-footer{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:8px 20px 14px;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px}',
      '.mgd-footerInfo{display:flex;align-items:center;gap:8px;min-width:0;flex-wrap:wrap}',
      '.mgd-footerActions{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-left:auto}',
      '.mgd-footer .mgd-link{text-align:left}',
      '@media(max-height:640px){.mgd-overlay{padding:12px}.mgd-list{min-height:92px}}',
    ].join('');

    function DigestIcon() {
      return h('svg', {
        className: 'mgd-icon',
        width: 15,
        height: 15,
        viewBox: '0 0 16 16',
        fill: 'none',
        'aria-hidden': true,
        focusable: false,
      },
      h('path', {
        d: 'M2.2 3.1h11.6a1.1 1.1 0 0 1 1.1 1.1v6.3a1.1 1.1 0 0 1-1.1 1.1H7.3L4.3 14v-2.4H2.2a1.1 1.1 0 0 1-1-1.1V4.2a1.1 1.1 0 0 1 1-1.1Z',
        stroke: 'currentColor',
        strokeWidth: 1.35,
        strokeLinejoin: 'round',
      }),
      h('path', {
        d: 'M4.2 6.1h7.6M4.2 8.6h4.8',
        stroke: 'currentColor',
        strokeWidth: 1.35,
        strokeLinecap: 'round',
      }));
    }

    function DigestButton({ sessionId, t, useSessionStatus, executeCommand }) {
      const running = useSessionStatus((statuses) => statuses.get(sessionId)?.running === true);
      const [phase, setPhase] = React.useState('idle');
      const [detail, setDetail] = React.useState('');
      const [elapsed, setElapsed] = React.useState(0);
      const [queuedBehindOther, setQueuedBehindOther] = React.useState(false);
      const [selectedName, setSelectedName] = React.useState('');
      const [selectedRangeLabel, setSelectedRangeLabel] = React.useState('');
      const [rangeDate, setRangeDate] = React.useState(() => todayInBeijing());
      const [rangeStartHour, setRangeStartHour] = React.useState(0);
      const [rangeStartMinute, setRangeStartMinute] = React.useState(0);
      const [rangeEndHour, setRangeEndHour] = React.useState(24);
      const [rangeEndMinute, setRangeEndMinute] = React.useState(0);
      const [pickerOpen, setPickerOpen] = React.useState(false);
      const [pickerView, setPickerView] = React.useState('pick');
      const [catalog, setCatalog] = React.useState(null);
      const [catalogLoading, setCatalogLoading] = React.useState(false);
      const [catalogError, setCatalogError] = React.useState('');
      const [query, setQuery] = React.useState('');
      const [filter, setFilter] = React.useState('all');
      const [submittingId, setSubmittingId] = React.useState('');
      const [pickerError, setPickerError] = React.useState('');
      const [pickerNotice, setPickerNotice] = React.useState('');
      const [scopeDraft, setScopeDraft] = React.useState([]);
      const [scopeSaving, setScopeSaving] = React.useState(false);
      const [revoking, setRevoking] = React.useState(false);
      const hintId = React.useId();
      const dialogTitleId = React.useId();
      const started = React.useRef(0);
      const runningRef = React.useRef(running);
      const sawRunning = React.useRef(false);
      const sawIdleAfterSubmit = React.useRef(false);
      const retryMode = React.useRef('picker');
      const lastRangeRef = React.useRef(null);
      const searchRef = React.useRef(null);
      const dialogRef = React.useRef(null);
      const pickerRequestRef = React.useRef(0);
      runningRef.current = running;

      const busy = phase === 'working' || phase === 'submitted';
      const pickerBusy = Boolean(submittingId) || scopeSaving || revoking;
      const rangeDraft = resolveRangeDraft(rangeDate, rangeStartHour, rangeStartMinute, rangeEndHour, rangeEndMinute);

      // A submitted request stays busy until the session has actually run and
      // returned to idle. The short grace period absorbs an idle gap between
      // consecutive turns so the button does not flicker back to idle.
      React.useEffect(() => {
        if (phase !== 'submitted') return undefined;
        if (running) {
          sawRunning.current = true;
          if (sawIdleAfterSubmit.current && queuedBehindOther) {
            sawIdleAfterSubmit.current = false;
            setQueuedBehindOther(false);
          }
          return undefined;
        }
        if (!sawRunning.current) return undefined;
        sawIdleAfterSubmit.current = true;
        const timer = setTimeout(() => {
          if (!runningRef.current) {
            sawRunning.current = false;
            sawIdleAfterSubmit.current = false;
            setQueuedBehindOther(false);
            setSelectedName('');
            setSelectedRangeLabel('');
            setPhase('idle');
            setDetail('');
          }
        }, 1500);
        return () => clearTimeout(timer);
      }, [phase, running, queuedBehindOther]);

      // Never leave the only entry point disabled forever if the assistant
      // never picks up the queued message.
      React.useEffect(() => {
        if (phase !== 'submitted' || running || sawRunning.current) return undefined;
        const timer = setTimeout(() => {
          if (runningRef.current || sawRunning.current) return;
          setQueuedBehindOther(false);
          setSelectedName('');
          setSelectedRangeLabel('');
          setDetail(t('startTimeout'));
          retryMode.current = 'picker';
          setPhase('error');
        }, START_GRACE_MS);
        return () => clearTimeout(timer);
      }, [phase, running]);

      // Never leave the only entry point disabled forever if the assistant
      // never finishes or stops responding.
      React.useEffect(() => {
        if (phase !== 'submitted') return undefined;
        const timer = setTimeout(() => {
          sawRunning.current = false;
          sawIdleAfterSubmit.current = false;
          setQueuedBehindOther(false);
          setSelectedName('');
          setSelectedRangeLabel('');
          setDetail(t('submittedTimeout'));
          retryMode.current = 'picker';
          setPhase('error');
        }, STUCK_MS);
        return () => clearTimeout(timer);
      }, [phase]);

      React.useEffect(() => {
        if (!busy) {
          setElapsed(0);
          return undefined;
        }
        const tick = () => setElapsed(Math.floor((Date.now() - started.current) / 1000));
        tick();
        const timer = setInterval(tick, 1000);
        return () => clearInterval(timer);
      }, [busy]);

      React.useEffect(() => {
        if (!pickerOpen) return undefined;
        const previous = typeof document !== 'undefined' ? document.activeElement : null;
        const timer = setTimeout(() => {
          try { searchRef.current?.focus(); } catch { /* ignored */ }
        }, 20);
        return () => {
          clearTimeout(timer);
          if (previous && typeof previous.focus === 'function') {
            try { previous.focus(); } catch { /* ignored */ }
          }
        };
      }, [pickerOpen]);

      const lastPickerViewRef = React.useRef(null);
      React.useEffect(() => {
        if (!pickerOpen) {
          lastPickerViewRef.current = null;
          return undefined;
        }
        if (lastPickerViewRef.current === null) {
          lastPickerViewRef.current = pickerView;
          return undefined;
        }
        if (lastPickerViewRef.current !== pickerView) {
          lastPickerViewRef.current = pickerView;
          try { dialogRef.current?.focus({ preventScroll: true }); } catch { /* ignored */ }
        }
        return undefined;
      }, [pickerOpen, pickerView]);

      React.useEffect(() => {
        if (!pickerOpen) return undefined;
        const onKeyDown = (event) => {
          if (event.key === 'Escape' && !pickerBusy) {
            event.preventDefault();
            event.stopPropagation();
            setPickerOpen(false);
            setPickerError('');
            return;
          }
          if (event.key !== 'Tab') return;
          const dialog = dialogRef.current;
          if (!dialog) return;
          const nodes = Array.from(dialog.querySelectorAll('button:not(:disabled),input:not(:disabled),select:not(:disabled),a[href]'))
            .filter((element) => element.getClientRects().length > 0);
          if (nodes.length === 0) {
            event.preventDefault();
            try { dialog.focus({ preventScroll: true }); } catch { /* ignored */ }
            return;
          }
          const index = nodes.indexOf(document.activeElement);
          if (event.shiftKey) {
            if (index <= 0) {
              event.preventDefault();
              nodes[nodes.length - 1].focus();
            }
          } else if (index === -1 || index === nodes.length - 1) {
            event.preventDefault();
            nodes[0].focus();
          }
        };
        document.addEventListener('keydown', onKeyDown, true);
        return () => document.removeEventListener('keydown', onKeyDown, true);
      }, [pickerOpen, pickerBusy]);

      async function loadCatalog(refresh) {
        const requestId = ++pickerRequestRef.current;
        setCatalogLoading(true);
        setCatalogError('');
        setPickerError('');
        try {
          const result = await postApi('/options', { refresh: refresh === true });
          if (requestId !== pickerRequestRef.current) return;
          setCatalog(result);
          setScopeDraft(Array.isArray(result.allowedSessionIds) ? result.allowedSessionIds : []);
        } catch (error) {
          if (requestId !== pickerRequestRef.current) return;
          setCatalogError(String(error?.message || error));
        } finally {
          if (requestId === pickerRequestRef.current) setCatalogLoading(false);
        }
      }

      function openPicker() {
        if (busy) return;
        setPickerOpen(true);
        setPickerView('pick');
        setQuery('');
        setFilter('all');
        setPickerError('');
        setPickerNotice('');
        setSubmittingId('');
        void loadCatalog(false);
      }

      function closePicker() {
        if (pickerBusy) return;
        setPickerOpen(false);
        setPickerError('');
      }

      function openScopeEditor() {
        if (!catalog?.capabilities?.editScope || pickerBusy) return;
        setScopeDraft(Array.isArray(catalog.allowedSessionIds) ? catalog.allowedSessionIds : []);
        setPickerView('scope');
        setQuery('');
        setFilter('all');
        setPickerError('');
        setPickerNotice('');
      }

      function leaveScopeEditor() {
        if (pickerBusy) return;
        setScopeDraft(Array.isArray(catalog?.allowedSessionIds) ? catalog.allowedSessionIds : []);
        setPickerView('pick');
        setQuery('');
        setFilter('all');
        setPickerError('');
        setPickerNotice('');
      }

      function toggleScope(id) {
        if (pickerBusy) return;
        setScopeDraft((current) => current.includes(id) ? current.filter((value) => value !== id) : [...current, id]);
      }

      async function saveScope() {
        if (pickerBusy || !catalog) return;
        const selected = new Set(scopeDraft);
        const ordered = (catalog.conversations || []).filter((item) => selected.has(item.id)).map((item) => item.id);
        setScopeSaving(true);
        setPickerError('');
        setPickerNotice('');
        try {
          const result = await postApi('/scope', { allowedSessionIds: ordered });
          setScopeSaving(false);
          setPickerView('pick');
          setQuery('');
          setFilter('all');
          setPickerNotice(t(result?.revoked ? 'scopeSavedRevoked' : 'scopeSaved'));
          await loadCatalog(true);
        } catch (error) {
          setScopeSaving(false);
          const message = String(error?.message || error);
          if (error?.revoked) {
            setCatalog((current) => current ? { ...current, active: null, permission: null } : current);
            await loadCatalog(false);
            setPickerError(t('scopeSaveFailedRevoked', { message }));
          } else {
            setPickerError(t('scopeSaveFailed', { message }));
          }
        }
      }

      async function revokeActive() {
        if (pickerBusy) return;
        setRevoking(true);
        setPickerError('');
        setPickerNotice('');
        try {
          await postApi('/revoke', {});
          setCatalog((current) => current ? { ...current, active: null, permission: null } : current);
          await loadCatalog(false);
          setPickerNotice(t('revoked'));
        } catch (error) {
          const message = String(error?.message || error);
          if (error?.revoked) {
            setCatalog((current) => current ? { ...current, active: null, permission: null } : current);
            await loadCatalog(false);
          }
          setPickerError(t('revokeFailed', { message }));
        } finally {
          setRevoking(false);
        }
      }

      async function submitDigest(queuedBefore) {
        const range = lastRangeRef.current;
        if (!range) {
          retryMode.current = 'picker';
          setDetail(t('rangeEmpty'));
          setPhase('error');
          return;
        }
        const line = `/group-digest --date=${range.date} --from=${range.startTime} --to=${range.endTime}`;
        try {
          const result = await executeCommand(line);
          if (!result || !result.ok) {
            const reason = String(result?.error?.message || t('commandFailed'));
            retryMode.current = 'command';
            setDetail(t('requestFailed', { message: reason }));
            setPhase('error');
            return;
          }
          const execution = result.value;
          if (!execution) {
            retryMode.current = 'picker';
            setDetail(t('unknownCommand'));
            setPhase('error');
            return;
          }
          if (execution.result?.kind !== 'success') {
            const message = String(execution.result?.text || t('commandFailed'));
            retryMode.current = /授权|选择|没有找到|尚未/.test(message) ? 'picker' : 'command';
            setDetail(message);
            setPhase('error');
            return;
          }
          retryMode.current = 'command';
          setDetail('');
          setQueuedBehindOther(queuedBefore);
          sawRunning.current = queuedBefore || runningRef.current;
          setPhase('submitted');
        } catch (error) {
          retryMode.current = 'command';
          setDetail(t('requestFailed', { message: String(error?.message || error || t('commandFailed')) }));
          setPhase('error');
        }
      }

      async function chooseConversation(conversation) {
        if (pickerBusy || busy) return;
        const range = resolveRangeDraft(rangeDate, rangeStartHour, rangeStartMinute, rangeEndHour, rangeEndMinute);
        if (!range.ok) {
          retryMode.current = 'picker';
          setPickerError(t(range.error === 'date' ? 'rangeInvalidDate' : 'rangeEmpty'));
          return;
        }
        const queuedBefore = runningRef.current;
        started.current = Date.now();
        setElapsed(0);
        setDetail('');
        setSelectedName(conversation.name);
        setSelectedRangeLabel(range.label);
        lastRangeRef.current = range;
        retryMode.current = 'picker';
        setSubmittingId(conversation.id);
        setPickerError('');
        setPickerNotice('');
        try {
          await postApi('/select', { conversationId: conversation.id });
        } catch (error) {
          setSubmittingId('');
          retryMode.current = 'picker';
          setPickerError(t('selectFailed', { message: String(error?.message || error) }));
          return;
        }
        setSubmittingId('');
        setPickerOpen(false);
        setPhase('working');
        await submitDigest(queuedBefore);
      }

      function trigger() {
        if (busy) return;
        if (phase === 'error') {
          if (retryMode.current === 'command') {
            const queuedBefore = runningRef.current;
            started.current = Date.now();
            setElapsed(0);
            setDetail('');
            setPhase('working');
            void submitDigest(queuedBefore);
          } else {
            openPicker();
          }
          return;
        }
        openPicker();
      }

      let label = t('button');
      let title = t('hint');
      let announcement = '';
      if (phase === 'working') {
        label = t('working');
        title = t('workingHint');
        announcement = t('announceWorking');
      } else if (phase === 'submitted') {
        if (queuedBehindOther) {
          label = t('queued');
          title = t('queuedHint');
          announcement = t('announceQueued');
        } else if (running || sawRunning.current) {
          label = t('generating');
          title = selectedName && selectedRangeLabel
            ? t('generatingHint', { name: selectedName, range: selectedRangeLabel })
            : t('generatingHintGeneric');
          announcement = t('announceGenerating');
        } else {
          label = t('pending');
          title = t('pendingHint');
          announcement = t('announcePending');
        }
      } else if (phase === 'error') {
        label = t('retry');
        title = t('retryHint', { message: detail });
      }

      function renderPicker() {
        const isScopeView = pickerView === 'scope';
        const conversations = catalog?.conversations || [];
        const allowedIds = Array.isArray(catalog?.allowedSessionIds) ? catalog.allowedSessionIds : [];
        const allowedSet = new Set(allowedIds);
        const active = catalog?.active || null;
        const activeId = active?.conversation?.id || '';
        const draftSet = new Set(scopeDraft);
        const inputAllowed = isScopeView
          ? conversations
          : conversations.filter((item) => allowedSet.size === 0 || allowedSet.has(item.id));
        const needle = query.trim().toLocaleLowerCase();
        const searched = inputAllowed.filter((item) => !needle
          || String(item.name).toLocaleLowerCase().includes(needle)
          || String(item.id).toLocaleLowerCase().includes(needle));
        const visible = filter === 'all' ? searched : searched.filter((item) => toCategory(item.category) === filter);
        const canEditScope = catalog?.capabilities?.editScope === true;
        const scopeValue = allowedIds.length === 0
          ? t('scopeAll')
          : t('scopeRestricted', { count: allowedIds.length });
        const permissionManaged = active?.conversation && catalog?.permission?.managed === true;
        const banners = [];
        if (pickerError) {
          banners.push(h('div', { key: 'error', className: 'mgd-banner', 'data-kind': 'error', role: 'alert' },
            h('span', { className: 'mgd-bannerText' }, pickerError)));
        }
        if (pickerNotice && !isScopeView) {
          banners.push(h('div', { key: 'notice', className: 'mgd-banner', role: 'status' },
            h('span', { className: 'mgd-bannerText' }, pickerNotice)));
        }
        if (catalogError && catalog) {
          banners.push(h('div', { key: 'catalog-error', className: 'mgd-banner', 'data-kind': 'error', role: 'alert' },
            h('span', { className: 'mgd-bannerText' }, t('loadFailed', { message: catalogError })),
            h('button', {
              type: 'button', className: 'mgd-link', disabled: catalogLoading || pickerBusy,
              onClick: () => { void loadCatalog(false); },
            }, t('retryLoad'))));
        }
        if (isScopeView) {
          const activeName = active?.conversation?.name || active?.conversation?.id || '';
          if (activeId && scopeDraft.length > 0 && !draftSet.has(activeId)) {
            const key = catalog?.permission?.managed === true ? 'scopeWillRevoke' : 'scopeWillRevokeLocal';
            banners.push(h('div', { key: 'scope-revoke-warning', className: 'mgd-banner', 'data-kind': 'warn', role: 'status' },
              h('span', { className: 'mgd-bannerText' }, t(key, { name: activeName }))));
          }
          if (allowedIds.length > 0 && scopeDraft.length === 0) {
            banners.push(h('div', { key: 'scope-widen-warning', className: 'mgd-banner', 'data-kind': 'warn', role: 'status' },
              h('span', { className: 'mgd-bannerText' }, t('scopeWillWiden'))));
          }
        }
        const isWholeDay = rangeStartHour === 0 && rangeStartMinute === 0 && rangeEndHour === 24 && rangeEndMinute === 0;
        const rangePanel = !isScopeView ? h('div', { className: 'mgd-range', role: 'group', 'aria-label': t('rangeTitle') },
          h('div', { className: 'mgd-rangeHead' },
            h('span', { className: 'mgd-rangeTitle' },
              t('rangeTitle'),
              h('span', { className: 'mgd-rangeTimezone' }, `· ${t('rangeTimezone')}`)),
            h('button', {
              type: 'button',
              className: 'mgd-link',
              disabled: pickerBusy || isWholeDay,
              title: t('rangeAllDayTitle'),
              onClick: () => {
                setRangeStartHour(0);
                setRangeStartMinute(0);
                setRangeEndHour(24);
                setRangeEndMinute(0);
              },
            }, t('rangeAllDay'))),
          h('div', { className: 'mgd-rangeControls' },
            h('label', { className: 'mgd-field' },
              h('span', null, t('rangeDate')),
              h('input', {
                className: 'mgd-dateInput',
                type: 'date',
                value: rangeDate,
                disabled: pickerBusy,
                'aria-label': t('rangeDate'),
                onChange: (event) => setRangeDate(event.target.value),
              })),
            h('div', { className: 'mgd-field' },
              h('span', null, t('rangeStart')),
              h('span', { className: 'mgd-timeSet' },
                h('select', {
                  className: 'mgd-select', value: String(rangeStartHour), disabled: pickerBusy,
                  'aria-label': t('rangeStartHour'),
                  onChange: (event) => setRangeStartHour(Number(event.target.value)),
                }, START_HOURS.map((hour) => h('option', { key: hour, value: String(hour) }, padTwo(hour)))),
                h('span', { className: 'mgd-timeColon', 'aria-hidden': true }, ':'),
                h('select', {
                  className: 'mgd-select', value: String(rangeStartMinute), disabled: pickerBusy,
                  'aria-label': t('rangeStartMinute'),
                  onChange: (event) => setRangeStartMinute(Number(event.target.value)),
                }, MINUTES.map((minute) => h('option', { key: minute, value: String(minute) }, padTwo(minute)))))),
            h('span', { className: 'mgd-rangeTo', 'aria-hidden': true }, '–'),
            h('div', { className: 'mgd-field' },
              h('span', null, t('rangeEnd')),
              h('span', { className: 'mgd-timeSet' },
                h('select', {
                  className: 'mgd-select', value: String(rangeEndHour), disabled: pickerBusy,
                  'aria-label': t('rangeEndHour'),
                  onChange: (event) => {
                    const hour = Number(event.target.value);
                    setRangeEndHour(hour);
                    if (hour === 24) setRangeEndMinute(0);
                  },
                }, END_HOURS.map((hour) => h('option', { key: hour, value: String(hour) }, padTwo(hour)))),
                h('span', { className: 'mgd-timeColon', 'aria-hidden': true }, ':'),
                h('select', {
                  className: 'mgd-select', value: String(rangeEndMinute), disabled: pickerBusy || rangeEndHour === 24,
                  'aria-label': t('rangeEndMinute'),
                  onChange: (event) => setRangeEndMinute(Number(event.target.value)),
                }, (rangeEndHour === 24 ? [0] : MINUTES).map((minute) => h('option', { key: minute, value: String(minute) }, padTwo(minute)))))),
          h('p', { className: 'mgd-rangeHint' }, t('rangeBoundaryHint')),
          !rangeDraft.ok
            ? h('p', { className: 'mgd-rangeError', role: 'alert' }, t(rangeDraft.error === 'date' ? 'rangeInvalidDate' : 'rangeEmpty'))
            : null))
          : null;

        let listArea;
        if (catalogLoading && !catalog) {
          listArea = h('div', { className: 'mgd-list' },
            h('div', { className: 'mgd-state', role: 'status', 'aria-live': 'polite' },
              h('span', { className: 'mgd-spinner', 'aria-hidden': true }),
              h('span', { className: 'mgd-stateTitle' }, t('loading')),
              h('span', { className: 'mgd-stateText' }, t('loadingHint'))));
        } else if (catalogError && !catalog) {
          listArea = h('div', { className: 'mgd-list' },
            h('div', { className: 'mgd-state', 'data-kind': 'error', role: 'alert' },
              h('span', { className: 'mgd-stateTitle' }, t('loadFailed', { message: catalogError })),
              h('button', {
                type: 'button', className: 'mgd-btn', disabled: catalogLoading || pickerBusy,
                onClick: () => { void loadCatalog(false); },
              }, t('retryLoad'))));
        } else if (visible.length === 0) {
          const noAllowed = !isScopeView && inputAllowed.length === 0 && allowedSet.size > 0;
          listArea = h('div', { className: 'mgd-list' },
            h('div', { className: 'mgd-state', role: 'status' },
              h('span', { className: 'mgd-stateTitle' }, t(noAllowed ? 'noAllowed' : 'noResults')),
              noAllowed && canEditScope
                ? h('button', { type: 'button', className: 'mgd-link', disabled: pickerBusy, onClick: openScopeEditor }, t('scopeButton'))
                : null));
        } else {
          listArea = h('div', {
            className: 'mgd-list',
            'aria-busy': submittingId ? 'true' : undefined,
          }, visible.map((item) => {
            const categoryKey = CATEGORY_KEYS[toCategory(item.category)];
            const isActive = item.id === activeId;
            const when = formatTime(item.lastMessageAt);
            if (isScopeView) {
              const checked = draftSet.has(item.id);
              return h('label', { key: item.id, className: 'mgd-row mgd-checkRow' },
                h('input', {
                  type: 'checkbox', className: 'mgd-checkbox', checked,
                  disabled: pickerBusy, onChange: () => toggleScope(item.id),
                }),
                h('span', { className: 'mgd-rowMain' },
                  h('span', { className: 'mgd-rowTop' },
                    h('span', { className: 'mgd-rowName' }, item.name),
                    isActive ? h('span', { className: 'mgd-activeMark' }, t('current')) : null),
                  h('span', { className: 'mgd-rowMeta' }, h('span', { className: 'mgd-badge' }, t(categoryKey)))));
            }
            const isSelecting = item.id === submittingId;
            return h('button', {
              key: item.id,
              type: 'button',
              className: 'mgd-row',
              'aria-current': isActive ? 'true' : undefined,
              'aria-busy': isSelecting ? 'true' : undefined,
              'data-active': isActive ? 'true' : undefined,
              disabled: pickerBusy || !rangeDraft.ok,
              title: item.name,
              onClick: () => { void chooseConversation(item); },
            },
            h('span', { className: 'mgd-avatar', 'aria-hidden': true }, initialOf(item.name)),
            h('span', { className: 'mgd-rowMain' },
              h('span', { className: 'mgd-rowTop' },
                h('span', { className: 'mgd-rowName' }, item.name),
                isActive ? h('span', { className: 'mgd-activeMark' }, `✓ ${t('current')}`) : null),
              h('span', { className: 'mgd-rowMeta' },
                h('span', { className: 'mgd-badge' }, t(categoryKey)),
                when ? h('span', { className: 'mgd-time' }, t('lastActivity', { time: when })) : null)),
            isSelecting
              ? h('span', { className: 'mgd-rowArrow mgd-spinner', 'aria-hidden': true })
              : h('span', { className: 'mgd-rowArrow', 'aria-hidden': true }, `${t('choose')} ›`));
          }));
        }

        const toolbar = h('div', { className: 'mgd-toolbar' },
          h('input', {
            ref: searchRef,
            className: 'mgd-search',
            type: 'search',
            value: query,
            disabled: pickerBusy,
            placeholder: t('searchPlaceholder'),
            'aria-label': t('searchLabel'),
            autoComplete: 'off',
            spellCheck: false,
            onChange: (event) => setQuery(event.target.value),
          }),
          !isScopeView
            ? h('button', {
                type: 'button', className: 'mgd-smallBtn',
                disabled: catalogLoading || pickerBusy,
                title: t('refreshTitle'), 'aria-label': t('refreshTitle'),
                onClick: () => { void loadCatalog(true); },
              }, catalogLoading ? h('span', { className: 'mgd-spinner', 'aria-hidden': true }) : t('refresh'))
            : null);

        const chips = h('div', { className: 'mgd-filters', role: 'group', 'aria-label': t('filterGroupLabel') },
          FILTERS.map(([value, key]) => h('button', {
            key: value,
            type: 'button',
            className: 'mgd-chip',
            'data-active': filter === value ? 'true' : 'false',
            'aria-pressed': filter === value,
            disabled: pickerBusy,
            onClick: () => setFilter(value),
          }, t(key))));

        const activeBar = !isScopeView && active
          ? h('div', { className: 'mgd-activeBar' },
              h('div', { className: 'mgd-activeText' },
                h('div', { className: 'mgd-activeTitle' },
                  h('span', { className: 'mgd-activeLabel' }, t('activeLabel')),
                  h('span', { className: 'mgd-activeName', title: active.conversation.name || active.conversation.id }, active.conversation.name || active.conversation.id)),
                h('div', { className: 'mgd-activeMeta' },
                  `${t('activeReadOnly')} · ${permissionManaged ? t('permissionSynced') : t('permissionLocal')}`)),
              h('button', {
                type: 'button', className: 'mgd-link', disabled: pickerBusy,
                onClick: () => { void revokeActive(); },
              }, revoking ? t('revoking') : t('revoke')))
          : null;

        let footer;
        if (isScopeView) {
          footer = h('div', { className: 'mgd-footer' },
            h('div', { className: 'mgd-footerInfo' },
              h('span', null, scopeDraft.length === 0
                ? t('scopeUnrestricted')
                : t('scopeSelectedCount', { count: scopeDraft.length })),
              scopeDraft.length > 0
                ? h('button', {
                    type: 'button', className: 'mgd-link', disabled: pickerBusy,
                    onClick: () => setScopeDraft([]),
                  }, t('clearScope'))
                : null),
            h('div', { className: 'mgd-footerActions' },
              h('button', {
                type: 'button', className: 'mgd-btn', disabled: pickerBusy,
                onClick: leaveScopeEditor,
              }, t('cancel')),
              h('button', {
                type: 'button', className: 'mgd-btn mgd-btnPrimary', disabled: pickerBusy || catalogLoading,
                onClick: () => { void saveScope(); },
              }, scopeSaving ? [h('span', { key: 's', className: 'mgd-spinner', 'aria-hidden': true }), t('saving')] : t('saveScope'))));
        } else {
          footer = h('div', { className: 'mgd-footer' },
            h('div', { className: 'mgd-footerInfo' },
              h('span', null, t('scopeLabel', { value: scopeValue })),
              h('button', {
                type: 'button', className: 'mgd-link',
                disabled: pickerBusy || !canEditScope,
                title: canEditScope ? t('scopeButtonTitle') : t('scopeReadonlyHint'),
                onClick: openScopeEditor,
              }, t('scopeButton'))));
        }

        const modal = h('div', {
          className: 'mgd-overlay',
          onMouseDown: (event) => {
            if (event.target === event.currentTarget) closePicker();
          },
        }, h('div', {
          ref: dialogRef,
          className: 'mgd-modal',
          role: 'dialog',
          'aria-modal': 'true',
          'aria-labelledby': dialogTitleId,
          tabIndex: -1,
        },
          h('div', { className: 'mgd-modalHeader' },
          h('div', { className: 'mgd-modalHeading' },
            h('h2', { id: dialogTitleId, className: 'mgd-modalTitle' }, isScopeView ? t('scopeTitle') : t('pickerTitle')),
            h('p', { className: 'mgd-modalSubtitle' }, isScopeView ? t('scopeExplain') : t('pickerSubtitle'))),
          h('button', {
            type: 'button', className: 'mgd-close', disabled: pickerBusy,
            'aria-label': t('close'), title: t('close'), onClick: closePicker,
          }, '×')),
        rangePanel,
        toolbar,
        chips,
        banners,
        activeBar,
        listArea,
        footer));
        return modal;
      }

      const portalAvailable = typeof document !== 'undefined' && document.body;
      const pickerModal = pickerOpen ? renderPicker() : null;
      const portal = pickerModal && createPortal && portalAvailable
        ? createPortal(pickerModal, document.body)
        : pickerModal;

      return h(React.Fragment, null,
        h('style', { key: 'mgd-style' }, CSS),
        h('button', {
          type: 'button',
          className: 'mgd-seat',
          'data-state': phase,
          'aria-label': label,
          'aria-describedby': hintId,
          'aria-busy': busy ? 'true' : undefined,
          'aria-haspopup': 'dialog',
          'aria-expanded': pickerOpen ? 'true' : 'false',
          title,
          'aria-disabled': busy ? 'true' : undefined,
          onClick: trigger,
        },
        busy
          ? h('span', { className: 'mgd-spinner', 'aria-hidden': true })
          : h(DigestIcon, null),
        h('span', { className: 'mgd-label' }, label),
        busy && elapsed >= 1
          ? h('span', { className: 'mgd-elapsed', 'aria-hidden': true }, `${elapsed}s`)
          : null),
        phase === 'error' && detail
          ? h('span', { className: 'mgd-notice', role: 'alert', title: detail },
              h('span', { className: 'mgd-notice-text' }, detail),
              h('button', {
                type: 'button',
                className: 'mgd-dismiss',
                'aria-label': t('dismiss'),
                title: t('dismiss'),
                onClick: () => {
                  setDetail('');
                  setQueuedBehindOther(false);
                  sawIdleAfterSubmit.current = false;
                  setSelectedName('');
                  setSelectedRangeLabel('');
                  retryMode.current = 'picker';
                  setPhase('idle');
                },
              }, '×'))
          : null,
        h('span', { id: hintId, className: 'mgd-sr' }, title),
        h('span', { className: 'mgd-sr', role: 'status', 'aria-live': 'polite' }, announcement),
        portal);
    }

    // Cordis checks nested remote services separately: accessing
    // ctx.remote.commands requires declaring 'remote.commands' as well,
    // even when the parent 'remote' service is already injected.
    return {
      inject: ['slots', 'remote', 'remote.commands', 'locale'],
      apply(ctx) {
        ctx.effect(
          () => ctx.locale.register(NS, { zh: ZH, en: EN }),
          'moect-group-digest: locale dictionaries',
        );
        const t = ctx.locale.bind(NS);
        function DigestSeat(props) {
          React.useSyncExternalStore(
            (listener) => ctx.locale.subscribe(listener),
            () => ctx.locale.getSnapshot(),
          );
          return h(DigestButton, {
            sessionId: props.sessionId,
            t,
            useSessionStatus: props.useSessionStatus,
            executeCommand: (line) => ctx.remote.commands.execute(props.sessionId, line, []),
          });
        }
        ctx.slots.inject('conversation.input.left', () => ctx.slots.register({
          name: 'conversation.input.left',
          id: 'moect-group-digest',
          order: 20,
          label: () => t('button'),
        }, DigestSeat));
      },
    };
  },
});
