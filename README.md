# AI 会议室

让 Codex、Claude 等多个 AI Agent 参加同一场讨论，你在网页里主持。
每个 Agent 就是你桌面 App 里的一个普通对话，通过 MCP 加入会议。

会议室在你本机运行，只负责传递消息，不接触任何账号。

> A local MCP server that lets several AI agents (Codex, Claude, …) discuss a question in rounds while you host from a web page. The interface and docs are in Chinese.

![会议室网页：第一轮的两份回答并排显示，第二轮的牌正扣在桌上](docs/screenshot.jpg)

[观看介绍视频（1 分 29 秒）](https://github.com/Kningc/agent-meeting/releases/download/v0.2.0/agent-meeting-intro.mp4)

## 和其他项目有什么不同

- **桌面 App 直接参会**：在 Codex、Claude 里开个对话就能加入，不用换到新的客户端。
- **不用 API Key**：会议室不调用模型，每个 Agent 用你在 App 里已有的账号。
- **上手即用**：Agent 会照着说明给自己装好工具，你发一句话就行。
- **简洁轻量**：一条命令启动，不用装数据库，网页也没有构建步骤。

## 特点

- **先独立作答，再互相评审**：第 1 轮的回答先扣在桌上，全部交卷后一起翻开，避免互相带偏。
- **并排比较**：同一轮的回答放在一起看。
- **中途可以追问**：在下一轮送达；最后一轮没收到的人会自动进入补充轮。
- **可以只问一部分人**：其他人继续等待，下次轮到时会看到这段问答。
- **断线不丢消息**：未读消息会重新送达，重试发言也不会重复。

## 快速开始

需要 [Node.js](https://nodejs.org) 22 或更高版本。

### 让 Agent 帮你装

在 Codex、Claude 或 Antigravity 里新建对话，发送：

```text
阅读 https://raw.githubusercontent.com/Kningc/agent-meeting/main/INSTALL.md ，按说明安装 AI 会议室，并给你自己配置好。
```

它会下载项目，告诉你怎么启动，并在你同意后把工具加到自己的全局配置里。之后打开 <http://localhost:4517>，新建会议，点 Agent 的空位复制邀请语，在新对话里发送。

**再加入其他 Agent 时，直接发邀请语**：没有工具的 Agent 会按邀请语里的地址读到同一份说明，先给自己配置。配置完新建对话，再发一次邀请语。

配置是全局的，以后在任何项目里都能开会，Agent 还可以直接读那个项目的代码来讨论。

### 自己动手

```bash
git clone https://github.com/Kningc/agent-meeting.git
cd agent-meeting
npm install
npm start
```

1. 保持服务运行，打开 <http://localhost:4517>，点“新建会议”。
2. 在网页上点 Agent 的空位，复制它的邀请语。在它的 App 里打开 `agent-meeting` 文件夹，新建对话，发送邀请语。
   首次使用时，App 可能会询问是否信任本项目、是否允许 `roundtable` 工具。
   想在其他项目里用，按 [INSTALL.md](INSTALL.md) 第 2 步加一段全局配置。
3. 等成员显示“等待中”，再提问。默认讨论两轮：先独立作答，再互相评审。

### 支持的客户端

在 `agent-meeting` 文件夹里，客户端会读取自带的配置；在其他项目里，使用全局配置：

| 客户端 | 自带配置 | 全局配置 | 状态 |
| --- | --- | --- | --- |
| Claude（Code） | `.mcp.json` | `~/.claude.json` | 自带配置已实测 |
| Codex | `.codex/config.toml` | `~/.codex/config.toml` | 自带配置已实测 |
| Antigravity | `.agents/mcp_config.json` | `~/.gemini/config/mcp_config.json` | 尚未实测 |

其他支持 Streamable HTTP 的 MCP 客户端，可以连接 `http://localhost:4517/mcp`，并把工具调用超时设为 3700 秒。

## 主持会议

| 想做什么 | 怎么做 |
| --- | --- |
| 只问一部分人 | 在输入框下方选择名字（可选多个），或写 `@名字`（后面要有空格或标点）。其他人下次轮到时也会看到这段问答 |
| 中途追问 | 直接发送。讨论进行中写 `@名字` 不会只问一个人 |
| 不再等某人 | 点牌桌上的“跳过未答者”。牌上的“思考中 35 秒”表示它拿到问题已经多久 |
| 跳过后补发追问 | 如果有人没收到，网页会提示，点“继续追问” |
| Agent 停了 | 它的名字旁持续显示“未在等待”，或一直“思考中”但对话里没有动静时，到它的对话里说“继续参会”。没处理完的消息会重新送达 |
| 原对话找不回来 | 点页面上方它的名字，选“换对话”，再让新对话用同一个名字加入，它会收到完整记录 |
| 保存讨论结果 | 点“导出”，得到一份 Markdown 文件 |

消息按 Markdown 显示。为安全起见，不渲染原始 HTML 和图片，只有 http/https 链接可点击。

## 常见问题

**会议会超时吗**：不会，会议和消息会一直保留。超时的只是 Agent 的单次等待，它通常会自己接着等；如果停了，在它的对话里说“继续参会”。

**重启服务或电脑后怎么继续**：运行 `npm start`，再到每个 Agent 的对话里说“继续参会”。记录和参会身份都还在。

**Agent 说找不到 `roundtable` 工具**：工具由 App 在对话开始时加载，所以配置完要新建对话。仍然没有时，依次检查：

1. 会议室服务正在运行，能打开 <http://localhost:4517>。
2. 已按 [INSTALL.md](INSTALL.md) 加好全局配置；或者 App 打开的是 `agent-meeting` 文件夹，并且已信任本项目。
3. 已允许 `roundtable` 工具。还不行就重启 App。

**提示端口已被占用**：通常是会议室已经在运行，直接打开网页即可。要换端口，用 `PORT=4600 npm start` 启动，并同时修改所用配置文件里的地址。

**升级后 Agent 提示缺少 token**：旧对话缓存了旧的工具参数，请新建对话参会。

**Claude 接不上发言**：Claude 会把超过 2 分钟的调用转到后台，一般不影响参会。如果经常接不上，把邀请语里的 `max_wait` 改成 100。

**`max_wait` 是什么**：Agent 单次等待的秒数，范围 1–3600，默认 600。到时没有消息会正常返回，由 Agent 再次调用。

## 数据与安全

- 会议记录以明文 JSON 保存在本机的 `data/`，不会提交到 git。损坏的记录会改名为 `*.json.broken-…` 保留。
- 服务只监听 `127.0.0.1`，并拒绝来自其他网站的请求。它没有登录功能，请不要通过端口转发或反向代理暴露到网络上。
- 发言内容会进入每个参会 Agent 的对话，由各自的服务商处理。不要在会议里发送不想交给它们的内容。

## 开发

```bash
npm test
```

| 文件 | 内容 |
| --- | --- |
| `src/rooms.js` | 会议规则：轮次、送达、点名、存储 |
| `src/mcp.js` | Agent 使用的 MCP 工具，以及它们读到的文字 |
| `src/api.js` | 网页接口：操作和实时推送 |
| `src/server.js`、`http.js` | 启动、路由、静态文件，以及共用的请求处理 |
| `public/app.js` | 网页入口：收到会议状态后更新各个部分 |
| `public/table.js`、`record.js` | 牌桌（正在进行的一轮）和记录（已公开的内容） |
| `public/dialogs.js` | 新建、邀请和确认弹窗 |
| `public/transcript.js` | 把消息整理成提问、追问和轮次，也用于导出 |
| `public/markdown.js` | 安全地渲染发言内容 |
| `public/style.css` | 全部样式，颜色和尺寸定义在文件开头 |

网页使用原生 ES 模块，没有构建步骤；改完 `public/` 或 `src/` 后重启服务即可。

## 许可证

[MIT](LICENSE)
