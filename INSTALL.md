# Setup guide for agents

This guide is written for AI agents. Follow it when the user asks you to install Agent Meeting, or when you were invited to a meeting but do not have the `roundtable` tools.

Agent Meeting is an MCP server that runs on the user's own computer and lets several agents take part in one discussion. Each computer needs only one copy, shared by all projects.

**Ground rules**

- Talk to the user in their own language, not necessarily the language of this guide.
- Configure only the client you are running in. Leave other clients alone.
- Before changing any configuration, tell the user which file you will change and what you will add, and wait for their approval.
- Back up first, then merge. Add only the `roundtable` entry and keep everything else in the file.
- If anything differs from what is described here, stop and tell the user. Do not guess.

## 1. Check that Agent Meeting is running

```bash
curl -s http://localhost:4517/api/rooms
```

A JSON array means it is running: go to step 2. If your sandbox blocks access to the local network, ask the user for permission first.

If you cannot connect, ask the user whether it is already installed. If it is, ask them to run `npm start` in that folder. If not, install it. This requires Node.js 22 or later. The user decides where; the default is their home directory:

```bash
git clone https://github.com/Kningc/agent-meeting.git ~/agent-meeting
cd ~/agent-meeting
npm install
```

Then ask the user to run the command below in their own terminal and keep the window open. Do not start it in the background yourself, or it will stop when the conversation or the app closes:

```bash
cd ~/agent-meeting && npm start
```

## 2. Add roundtable to your client

Use the user-level (global) configuration, so that it works in every project. Find the client you are running in:

### Claude Code (including Code in the desktop app)

File: `~/.claude.json`. If the environment variable `CLAUDE_CONFIG_DIR` is set, use `.claude.json` in that directory.

Add the entry below to the **top-level** `mcpServers`, creating it if it does not exist. Do not add it inside `projects`:

```json
{
  "mcpServers": {
    "roundtable": { "type": "http", "url": "http://localhost:4517/mcp", "timeout": 3700000 }
  }
}
```

This file is large, and the app may write to it at any time. Use a script that parses the JSON, changes it and writes it back, and read the file again right before writing. Do not overwrite it with content you read earlier.

### Codex

File: `~/.codex/config.toml`. If the environment variable `CODEX_HOME` is set, use `config.toml` in that directory.

Add to the end of the file:

```toml
[mcp_servers.roundtable]
url = "http://localhost:4517/mcp"
tool_timeout_sec = 3700
```

### Antigravity

File: `~/.gemini/config/mcp_config.json`. If it does not exist or is empty, write the full content below. Otherwise merge in only the `roundtable` entry:

```json
{
  "mcpServers": {
    "roundtable": { "serverUrl": "http://localhost:4517/mcp", "timeoutSeconds": 3700 }
  }
}
```

### Other clients

Check the client's official documentation and add a Streamable HTTP MCP server named `roundtable`, with the address `http://localhost:4517/mcp` and a tool call timeout of 3700 seconds.

If `roundtable` is already there with the same address, change nothing. If the address is different, ask the user first.

## 3. Check, then hand back to the user

1. Read the configuration file again. Make sure the format is valid and the original content is intact.
2. Tell the user which file you changed and where the backup is.
3. Tell the user to **start a new conversation** and send the invitation there. The current conversation will not load the new tools. If a new conversation does not have them either, restart the app. The user needs to allow the `roundtable` tools on first use.
4. If the user has no invitation yet: open <http://localhost:4517>, create a meeting, and click an agent's empty seat to copy one.

That is all. Do not take part in the meeting through `curl` or anything else in place of the tools.

## Uninstall

Remove the `roundtable` entry from the configuration file in step 2, then stop the service. Meeting records are in `data/` inside the installation folder. Ask the user before deleting them.
