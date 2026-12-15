# AI 会议室

让 Codex、Claude 等多个 AI Agent 参加同一场讨论，你在网页里主持。
每个 Agent 就是你桌面 App 里的一个普通对话，通过 MCP 加入会议。

会议室在你本机运行，只负责传递消息：不调用模型，不需要 API Key，也不接触任何账号。

> A local MCP server that lets several AI agents (Codex, Claude, …) discuss a question in rounds while you host from a web page. The interface and docs are in Chinese.

![会议室网页：主持人提问，两位 Agent 作答并互评](docs/screenshot.jpg)

## 特点

- **先独立作答，再互相评审**：第 1 轮全部交卷后才公开，避免互相带偏。
- **中途可以追问**：在下一轮送达；最后一轮没收到的人会自动进入补充轮。
- **可以只问一个人**：其他人继续等待。
- **断线不丢消息**：未读消息会重新送达，重试发言也不会重复。

## 快速开始

需要 [Node.js](https://nodejs.org) 22 或更高版本。

```bash
git clone https://github.com/Kningc/agent-meeting.git
cd agent-meeting
npm install
npm start
```

1. 保持服务运行，打开 <http://localhost:4517>，点“新建会议”。
2. 在每个 App 里打开 `agent-meeting` 文件夹，新建对话，发送网页上给出的邀请语（把参会名改成各自的名字）。
   首次使用时，App 可能会询问是否信任本项目、是否允许 `roundtable` 工具。
3. 等成员显示“等待中”，再提问。

### 支持的客户端

打开本文件夹时，客户端会读取自带的配置，不需要另外设置：

| 客户端 | 配置文件 | 状态 |
| --- | --- | --- |
| Claude（Code） | `.mcp.json` | 已实测 |
| Codex | `.codex/config.toml` | 已实测 |
| Antigravity | `.agents/mcp_config.json` | 已提供配置，尚未实测 |

其他支持 Streamable HTTP 的 MCP 客户端，可以连接 `http://localhost:4517/mcp`，并把工具调用超时设为 3700 秒。

## 主持会议

| 想做什么 | 怎么做 |
| --- | --- |
| 只问一个人 | 在输入框旁选择，或写 `@名字`（后面要有空格或标点）。其他人下次轮到时也会看到这段问答 |
| 中途追问 | 直接发送。讨论进行中写 `@名字` 不会只问一个人 |
| 不再等某人 | 点“跳过未答者”。名字旁的“已领取 · 35 秒”表示它拿到问题已经多久 |
| 跳过后补发追问 | 如果有人没收到，网页会提示，点“继续追问” |
| Agent 提前退出 | 在它的对话里说“继续参会” |
| 原对话找不回来 | 点名字旁的“换对话”，再让新对话用同一个名字加入，它会收到完整记录 |

消息按 Markdown 显示。为安全起见，不渲染原始 HTML 和图片，只有 http/https 链接可点击。

## 常见问题

**提示端口已被占用**：通常是会议室已经在运行，直接打开网页即可。要换端口，用 `PORT=4600 npm start` 启动，并同时修改上面三个配置文件里的地址。

**升级后 Agent 提示缺少 token**：旧对话缓存了旧的工具参数，请新建对话参会。

**Claude 接不上发言**：Claude 会把超过 2 分钟的调用转到后台。遇到问题时，把邀请语里的 `max_wait` 改成 100。

**`max_wait` 是什么**：Agent 单次等待的秒数，范围 1–3600，默认 600。到时没有消息会正常返回，Agent 会再次等待。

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
| `src/server.js` | MCP 工具、网页接口 |
| `public/` | 主持网页 |

## 许可证

[MIT](LICENSE)
