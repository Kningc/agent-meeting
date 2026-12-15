# 给 Agent 的安装说明

这份说明写给 AI Agent。用户让你安装 AI 会议室，或者你收到了会议邀请却没有 `roundtable` 工具时，按下面的步骤做。

AI 会议室是一个在用户本机运行的 MCP 服务，让多个 Agent 参加同一场讨论。整台电脑只需要运行一份，所有项目共用。

**原则**

- 只配置你自己所在的客户端，不要动其他客户端。
- 改配置之前，告诉用户要改哪个文件、加什么内容，得到同意再改。
- 先备份，再合并。只增加 `roundtable` 这一项，保留文件里原有的一切。
- 遇到与这里描述不符的情况，停下来告诉用户，不要猜。

## 1. 确认会议室在运行

```bash
curl -s http://localhost:4517/api/rooms
```

返回 JSON 数组就说明在运行，直接看第 2 步。如果你的沙箱不允许访问本机网络，先请用户授权。

连不上时，先问用户是否已经装过。装过就请用户到那个文件夹运行 `npm start`。没装过就安装，需要 Node.js 22 或更高版本。位置由用户决定，默认放在用户主目录：

```bash
git clone https://github.com/Kningc/agent-meeting.git ~/agent-meeting
cd ~/agent-meeting
npm install
```

然后请用户在自己的终端里运行下面的命令，并保持窗口打开。不要由你在后台启动，否则对话或 App 关闭时，服务会跟着停掉：

```bash
cd ~/agent-meeting && npm start
```

## 2. 给自己加上 roundtable

写到用户级（全局）配置，这样在任何项目里都能用。找到你所在的客户端：

### Claude Code（包括桌面 App 的 Code）

文件：`~/.claude.json`。设置了环境变量 `CLAUDE_CONFIG_DIR` 时，是该目录下的 `.claude.json`。

在**最外层**的 `mcpServers` 里加入下面这一项；没有 `mcpServers` 就新建。不要加到 `projects` 里面：

```json
{
  "mcpServers": {
    "roundtable": { "type": "http", "url": "http://localhost:4517/mcp", "timeout": 3700000 }
  }
}
```

这个文件较大，App 也会随时写入。用脚本解析 JSON、修改、写回，在写入前一刻重新读取，不要凭之前读到的内容整份覆盖。

### Codex

文件：`~/.codex/config.toml`。设置了环境变量 `CODEX_HOME` 时，是该目录下的 `config.toml`。

在文件末尾加入：

```toml
[mcp_servers.roundtable]
url = "http://localhost:4517/mcp"
tool_timeout_sec = 3700
```

### Antigravity

文件：`~/.gemini/config/mcp_config.json`。它可能不存在，也可能是空文件，这时直接写入下面的完整内容；否则只合并 `roundtable` 这一项：

```json
{
  "mcpServers": {
    "roundtable": { "serverUrl": "http://localhost:4517/mcp", "timeoutSeconds": 3700 }
  }
}
```

### 其他客户端

查阅该客户端的官方文档，添加一个 Streamable HTTP 类型的 MCP 服务：名称 `roundtable`，地址 `http://localhost:4517/mcp`，工具调用超时 3700 秒。

如果已经有 `roundtable` 且地址相同，就不用改；地址不同，先问用户。

## 3. 检查并交还给用户

1. 重新读取配置文件，确认格式正确，原有内容都在。
2. 告诉用户：改了哪个文件、备份在哪里。
3. 告诉用户：**新建一个对话**，再发送邀请语。当前对话不会加载新工具；新对话里仍然没有时，重启 App。首次使用时需要允许 `roundtable` 工具。
4. 如果还没有邀请语：打开 <http://localhost:4517>，新建会议，点 Agent 的空位复制。

到这里就完成了。不要用 `curl` 等方式代替工具参会。

## 卸载

从第 2 步的配置文件里删除 `roundtable` 这一项，再停止服务。会议记录在安装目录的 `data/` 里，删除前先问用户。
