# 会话时段总结（dsh-moect-group-digest）

适用与Moecct的小插件，由我和DS合力砍下83分（雾  
为 DeepSeek Harness（DSH）增加一个「选日期、选时段、选会话，点一下出总结」的入口。它把 Moect 当前快照里的任意会话与北京时间任意分钟级时段交给你选择，只授权最后点选的那一个会话，并让当前助手只读、总结所选范围内的消息。

> 这是一个非官方社区插件，与 DeepSeek、腾讯微信及 Moect 官方没有隶属关系。它通过 Windows UI Automation 操作本机桌面应用；应用更新界面后可能需要适配。请先阅读「前提与限制」。

## 动机
有时候群聊太多，那种一天拉上近一千条的群里面同时充斥着大量的无用消息，但是偏偏在这种史海中还确实有你想要的那一点有用事件走向或者市场讨论趋势，在受尽微信雷霆加载与膨胀的聊天记录缓存折磨之后，我发现了Moect，他可以在极低资源消耗下直接提取聊天快照，但是每次都要自己点开拉去聊天快照，再用AI去问去限定群聊范围的限制内容我又嫌麻烦，直接做个小插件自己总结吧。

## 功能

- 日期为完整自然日；起止时刻精确到分钟，支持同一自然日内的任意 `HH:mm` 范围，包含开始、不包含结束。
- 在输入框工具栏提供「会话时段总结」按钮和选择器，可选择群聊、好友单聊、公众号或其他 Moect 会话。
- 只授权最后选中的一个会话；可在选择器里撤销授权，或用 `allowedSessionIds` 限制可选范围。
- 可选地把 DSH 现有 `mcp-moect` 配置的 `--session` 白名单同步到同一个会话。
- 自动打开或唤醒微信与 Moect；微信停在可直接确认的「进入微信」界面时会自动点一次。
- 提供 `moect_group_daily_summary` 工具和 `/group-digest` 命令，沿用兼容的名称。

## 安装

**从 GitHub 安装（推荐）**

1. 在 DeepSeek Harness 的「插件」页面点击「添加插件」。
2. 输入仓库地址 `https://github.com/Quadmension4/dsh-moect-group-digest`（或 `github:Quadmension4/dsh-moect-group-digest`），按界面提示安装并启用。

   > 通过 Git 地址安装时，系统 `PATH` 中需要有 Git，供 DSH 的包管理器拉取仓库。仓库是纯 JavaScript，无运行时 npm 依赖、无构建步骤。

3. 在插件配置中填写本机微信和 Moect 的路径。可执行文件路径没有内置默认值，插件不会猜测安装位置，也不包含任何机器专属路径：

```yaml
# 合并进 DSH profile 的 cordis.patch.yml；实际 profile 位置以你的 DSH 安装为准。
- id: moect-group-digest
  name: dsh-moect-group-digest
  config:
    wechatExe: 'C:\Program Files\Tencent\Weixin\Weixin.exe' # 改成你的微信可执行文件
    moectExe: 'C:\Program Files\Moect\Moect.exe'            # 改成你的 Moect.exe
    # 可选：不写时取 moectExe 同目录下的 MoectMCP.exe
    # moectMcpExe: 'C:\Program Files\Moect\MoectMCP.exe'
    # 可选：不写时取 %LOCALAPPDATA%\Moect\config.json
    # moectConfigPath: 'D:\YourData\Moect\config.json'
```

4. 在对话输入框工具栏点击「会话时段总结」，选一个会话并按界面提示确认读取授权。配置修改由 DSH 热重载插件。

没有 Git 时，可以在同一个「添加插件」输入框中改用 GitHub 的源码压缩包地址，不需要 Git：

```text
https://github.com/Quadmension4/dsh-moect-group-digest/archive/refs/heads/main.tar.gz
```

也可以输入本仓库在本机的绝对目录进行本地安装。当前未发布到 npm，直接输入裸包名 `dsh-moect-group-digest` 不会从注册表找到它。

## 怎么用

- **点击按钮**：对话输入框工具栏左侧的「**会话时段总结**」会打开选择器。
  - 「**日期与时间段**」可设置年月日、开始和结束的小时/分钟；「全天」恢复为 `00:00–24:00`。默认今天全天。范围无效时不能选择会话。
  - 会话列表来自 Moect 当前快照的仅元数据查询，可按名称/ID 搜索，也支持类别筛选。打开选择器不会读取聊天正文。
  - 点选会话后，它成为当前唯一授权会话；若存在可编辑的 `mcp-moect` 行，会同时收窄其 `--session`。随后同步快照，并将一份只针对所选会话与时段的中文总结请求交给当前助手。
  - 顶部显示当前授权会话；修改读取范围或撤销授权都在选择器里完成。切换会话会让旧会话的分页与缓存失效。插件重新加载时，若 `mcp-moect` 恰好只有一个有效会话，会把它恢复为当前授权。
  - 选择后按钮会显示「正在同步…」「已提交，等待助手…」「生成中…」等状态；失败时变为「重试总结」并展示原因。若提交后助手未在 30 秒内开始处理，或生成等待超过 15 分钟，按钮会恢复可重试状态；同一 DSH 会话已有按钮提交的总结在进行时不会重复发起。
- **对助手说**：先在按钮里选好会话，再说例如「总结这个会话 2026-12-19 09:30 到 18:45 的聊天」。助手调用 `moect_group_daily_summary`：
  - `date`: `YYYY-MM-DD`，省略为今天（北京时间）。
  - `start_time`: `HH:mm`，省略为 `00:00`。
  - `end_time`: `HH:mm` 或 `24:00`，省略为 `24:00`。
  - `cursor`: 传回上一页返回的 `next_cursor`，并保持相同 `date/start_time/end_time`，直到 `next_cursor` 为 `null`。
  - 工具不接受会话参数，只能读取当前已授权的会话。未授权或授权已切换时请通过按钮重新选择。
- **命令**：`/group-digest [会话名或ID] [YYYY-MM-DD] [--from=HH:mm] [--to=HH:mm]`。例如：
  - `/group-digest`：当前授权会话、今天、全天。
  - `/group-digest 好友甲 --date=2026-12-18 --from=09:30 --to=18:45`。
  - `/group-digest --from=20:15 --to=24:00`：当前授权会话、今天 20:15 到当天结束。
  - 只写 `--from` 或 `--to` 时另一端取默认值；同名会话有多个时必须用 ID。省略会话名时使用当前授权会话，日期省略为今天。

## 时间范围怎么算

- **完整年月日**：`date=YYYY-MM-DD` 按 `Asia/Shanghai` 自然日解释。
- **起止时刻**：`HH:mm`，允许一位数小时输入（`9:05` 会规范成 `09:05`）。
- **半开区间 `[开始, 结束)`**：包含开始、不包含结束。例如 `2026-12-19 09:30–18:45` 读取 `2026-12-19T09:30:00+08:00` 至 `2026-12-19T18:44:59+08:00`。相邻时段不重叠。
- **整天**：`00:00–24:00`。`24:00` 只能作为结束边界，表示读到当天 `23:59:59`；不能用于开始时刻，也不能写成 `24:01`。
- 结束必须晚于开始；范围限定在一个自然日内，跨日请拆成多次总结。发往 Moect 的边界带 `+08:00` 偏移。

## 读取范围与权限

1. **哪些会话可以被选择**：`allowedSessionIds`。默认 `[]` 表示任意 Moect 会话都可被选；填入一组会话 ID 后，选择器、命令和实际读取都只允许这些会话。
2. **当前真正能读哪个会话**：始终只有最后点选（或命令明确指定）的那一个。时间范围只决定读取该会话的哪一段，不影响会话白名单。

MoectMCP 自己的白名单机制是 `--session <ID>` 可重复，给了参数就只允许这些会话；**不传 `--session` 反而等于放开全部**。插件用相互隔离的子进程：

- **列表进程**：只调用 `list_conversations` 取会话元数据，用于选择器；不会在该进程上使用 `read_messages`。如果配置了 `allowedSessionIds`，列表进程也会带上对应 `--session`。
- **消息读取进程**：每次取消息新建进程，启动参数有且只有 `--session <当前授权会话 ID>`。分页共用同一个授权令牌；切换或撤销后旧游标立即失效。工具不接受会话参数，所以模型无法通过它读取其他会话。

### 与 DSH 里已有的 Moect MCP 权限同步

默认 `syncMoectMcpAccess: true`。若当前 profile 中存在命令为 `MoectMCP.exe` 的 DSH MCP 行（通常 id 为 `mcp-moect`），选择会话时插件会通过 DSH 的配置编辑服务更新该行的 `args`：

```text
原来：--session example-group@chatroom
选择后：--session <新选中的会话ID>
```

只替换 `--session <ID>` / `--session=<ID>`，`--data-dir` 等其他参数原样保留。配置编辑由 DSH 的 `configEditor` 完成并即时重载，不直接手改 profile。若该行存在但修改失败，本次选择会报错并且**不会只放开插件自己**；若 profile 没有这类 MCP 行，插件仍可用自己的受限读取流程。设为 `false` 可完全不碰内置 Moect MCP。

撤销后的占位会话 ID 是 `dsh-moect-digest:no-authorized-session`：它不会出现在 Moect 快照中，达到「零授权」效果。

### 修改读取范围

**在界面里改（推荐）**：选择器底部显示「读取范围：全部会话 / 指定 N 个会话」，点「修改读取范围…」勾选后保存。清空并保存恢复为任意会话可选。若当前授权不在新范围内，会同时撤销当前授权（包括同步撤销 `mcp-moect` 的权限）。

**手工改配置**：在 profile 的 `cordis.patch.yml` 插件行中设置：

```yaml
- id: moect-group-digest
  name: dsh-moect-group-digest
  config:
    allowedSessionIds:
      - "example-group@chatroom"
      - "example-contact"
```

`allowedSessionIds` 写 YAML 列表或换行/逗号分隔的字符串均可。上面的会话 ID 只是示例，请替换为你自己的值；不要提交真实 ID 到公开仓库。`syncMoectMcpAccess` 与各调优项见下节。

## 一次点击背后发生了什么

1. 选择器调用 `MoectMCP.exe list_conversations` 取会话元数据；之后 20 秒内的重复打开复用列表缓存。此阶段不访问网络或聊天正文。
2. 点选后，Host 校验会话在 `allowedSessionIds` 内，更新 `mcp-moect` 的 `--session`（如启用且存在），建立一次性授权并清空旧缓存。按钮以 `/group-digest --date=YYYY-MM-DD --from=HH:mm --to=HH:mm` 提交已校验的范围。
3. 通过 Windows UI Automation 查找微信与 Moect 窗口；没有就启动并等待。若微信停在可直接确认的「进入微信」界面，会点一次并等待主界面；出现「该账号已登录」提示时会点「我知道了」。需要扫码或手机验证时只观察、不点击并提示用户。随后在 Moect 点左侧「会话」显示刷新图标，再点「重新连接并整理微信」。点击会短暂把 Moect 切到前台并移动鼠标，之后恢复原鼠标位置和原前台窗口。
4. 只读观察 Moect 的本地 `config.json`，等待这次 `connect` 任务为 `completed` 且 `library.root` 换成新目录；失败、取消或超时都会给出原因。
5. 通过 Moect 自带的只读 `MoectMCP.exe`（stdio MCP，不依赖 DSH 预挂载的 Moect 工具）分页读取所选会话在所选时段的全部消息。读取边界带 `+08:00`，返回后按时间从早到晚整理并缓存。
6. 工具按页返回（默认最多约 140 条或 24,000 字符），由助手继续读完剩余页并生成总结。若 30 秒内刚同步过可复用新快照。命令入口分别报告「同步未完成」和「快照已同步，但没能把总结请求交给助手」等失败，便于判断该重试哪一步。

## 配置项

可执行文件路径没有内置默认值，必须按本机安装位置填写。其余为可选调优项，可在 profile 插件行的 `config` 中覆盖：

| 键 | 默认值 / 含义 |
|---|---|
| `allowedSessionIds` | `[]`：可选/授权会话 ID 白名单；空数组表示任意会话可选（每次仍只授权一个） |
| `syncMoectMcpAccess` | `true`：选择/撤销时把现有 `mcp-moect` 的 `--session` 同步收窄；`false` 则不碰它 |
| `wechatExe` | **必填**：本机微信可执行文件完整路径 |
| `moectExe` | **必填**：本机 `Moect.exe` 完整路径 |
| `moectMcpExe` | 可选：本机 `MoectMCP.exe` 完整路径；不写时取 `moectExe` 同目录的 `MoectMCP.exe` |
| `moectConfigPath` | `%LOCALAPPDATA%\Moect\config.json`（只读轮询，不直接写入） |
| `appStartTimeoutMs` | `30000`：等待应用窗口出现与直接登录完成 |
| `syncTimeoutMs` | `180000`：等待 Moect 新快照 |
| `freshWindowMs` | `30000`：刚同步后复用新快照的窗口 |
| `mcpTimeoutMs` | `60000`：单次 MoectMCP 启动/响应超时 |
| `catalogCacheMs` | `20000`：选择器会话列表缓存时间；`0` 表示每次重查 |
| `pageMaxChars` / `pageMaxMessages` | `24000` / `140`：给助手的单页上限 |

日期和时段是每次调用参数，不是配置项；也不需要手工维护 `groupId` / `groupName`。

## 前提与限制

- Windows 10/11 + Windows PowerShell 5.1（系统自带），DSH Web/Desktop `^0.3.0-rc.4`。
- 需要电脑微信与 Moect，且 **Moect 已至少手动连接过一次微信归档**。微信已登录，或停在可直接点「进入微信」的确认界面时可以直接开始；需要扫码或手机验证时请在微信窗口自行完成，插件会停下并提示。Moect 未首次连接、正忙或登录不完整时刷新不会成功。
- 微信或 Moect 升级可能改变界面。自动点击在 Moect 2.0.0 默认布局上测试，其他布局可能失效；窗口最小化时会先尝试恢复。点击依赖 Windows UI Automation 与鼠标控制，远程桌面断开、锁屏或权限受限时可能不可用。
- 消息内容取决于 Moect 快照：图片/视频可能只是 `[图片]`/`[视频]` 等占位文本，Moect 截断的长消息会带 `text_truncated` 标记。总结由当前模型生成，聊天中转述的传言应视为未证实信息。公众号/其他会话以 Moect 返回的类别展示。
- 单次时段超过 200 个 Moect 分页会明确报错；Moect 分页上限为 50 条/页。
- 授权令牌与分页缓存只在插件进程内存中；插件停用/卸载、DSH 重启或重载后由 `mcp-moect` 的唯一 `--session` 恢复上次选择。撤销后若手工把 `mcp-moect` 改成别的允许值，属于你的 DSH 配置层授权，插件不会偷偷覆盖。
- 插件只负责总结流程，不会定时运行，也不会把总结发到微信。

## 文件与测试

- Host：`index.js`（工具、`/group-digest`、授权状态、仅 owner 可访问的选择器接口）、`lib/time-range.js`、`lib/access-scope.js`、`lib/moect-sync.js`、`lib/moect-mcp.js`、`scripts/window-automation.ps1`。
- Client：`client.js`（工具栏按钮、日期与起止时间控件、选择器、范围管理与同步状态、中英文字符串）。
- 测试：在插件目录运行 `npm test`（Node 24）。覆盖时段校验、参数解析、`--session` 构造、Moect 分页顺序、授权/范围/配置写入失败、按钮调用命令回归与微信直接登录状态回归。当前 39 项通过。
- 停用或移除插件后按钮、工具、命令和选择器接口立即撤销；Moect 快照与配置保持原样。`mcp-moect` 的 `--session` 属于 profile 配置层，可自行修改/恢复。

## 隐私说明

- 不需要任何 API Token、密码或云端账号；不读取或改写微信凭据、密钥或登录令牌。
- 没有遥测、统计、广告或远程代码下载。插件只在本机运行，并与本机微信、Moect、`MoectMCP.exe` 和 DSH 通信。
- 自动登录只点微信自己提供的「进入微信」直接确认按钮，以及账号已登录时的「我知道了」提示；不会输入密码、扫码、操作手机验证或绕过其他登录步骤。
- 读取到的会话名称、元数据与所选时段的消息会进入当前 DSH 会话上下文用于生成总结；这些内容是否由云端模型处理取决于当前会话使用的模型与 DSH 配置。插件不会在微信里发消息、改设置或点开聊天。
- 上报问题前请为截图、日志、配置示例中的会话 ID、昵称、路径和聊天内容打码。

## 许可

[MIT](LICENSE) © dsh-moect-group-digest contributors
