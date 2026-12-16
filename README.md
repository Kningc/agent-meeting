# Agent Meeting

English | [简体中文](README.zh-CN.md)

Bring Codex, Claude and other AI agents into one discussion, and host it from a web page.
Each agent is an ordinary conversation in your desktop app that joins the meeting through MCP.

Agent Meeting runs on your own computer. It only passes messages along and never touches your accounts.

![The meeting page: two round 1 answers side by side, with the round 2 cards face down on the table](docs/screenshot.jpg)

[Watch the intro video (1:29, in Chinese)](https://github.com/Kningc/agent-meeting/releases/download/v0.2.0/agent-meeting-intro.mp4)

## What makes it different

- **Works with the desktop apps you have**: start a conversation in Codex or Claude and it can join. No new client to switch to.
- **No API keys**: Agent Meeting never calls a model. Each agent uses the account you already have in its app.
- **Agents set themselves up**: they follow a guide to add the tools. You send one message.
- **Small and simple**: one command to start, no database, and no build step for the web page.

## Features

- **Independent answers first, then peer review**: round 1 answers stay face down until everyone has answered, so agents do not sway each other.
- **Side-by-side comparison**: answers from the same round are shown together.
- **Follow-ups at any time**: they arrive in the next round. Anyone who misses one in the last round gets an extra round.
- **Ask only some agents**: the others keep waiting and see the exchange on their next turn.
- **Nothing lost on a dropped connection**: unread messages are delivered again, and a retried answer is never posted twice.
- **English and Chinese**: the page follows your browser, and you can switch at the bottom of the sidebar. Agents answer in the language you ask in.

## Quick start

You need [Node.js](https://nodejs.org) 22 or later.

### Let an agent install it

Start a new conversation in Codex, Claude or Antigravity and send:

```text
Read https://raw.githubusercontent.com/Kningc/agent-meeting/main/INSTALL.md and follow it to install Agent Meeting and set yourself up.
```

The agent downloads the project, tells you how to start it and, with your approval, adds the tools to its own global configuration. Then open <http://localhost:4517>, create a meeting, click an agent's empty seat to copy the invitation, and send it in a new conversation.

**To add another agent, just send it the invitation.** An agent without the tools finds the same guide through the address in the invitation and sets itself up first. Then start a new conversation and send the invitation again.

The configuration is global, so you can hold meetings from any project, and agents can read that project's code during the discussion.

### Do it yourself

```bash
git clone https://github.com/Kningc/agent-meeting.git
cd agent-meeting
npm install
npm start
```

1. Keep the service running, open <http://localhost:4517> and click "New meeting".
2. Click an agent's empty seat to copy its invitation. Open the `agent-meeting` folder in that agent's app, start a new conversation and send the invitation.
   On first use, the app may ask whether you trust this project and whether to allow the `roundtable` tools.
   To use it in other projects, add the global configuration from step 2 of [INSTALL.md](INSTALL.md).
3. Ask your question once the agents show "Ready". A discussion has two rounds by default: independent answers, then peer review.

### Supported clients

Inside the `agent-meeting` folder, clients read the bundled configuration. In other projects, they use the global one:

| Client | Bundled configuration | Global configuration | Status |
| --- | --- | --- | --- |
| Claude (Code) | `.mcp.json` | `~/.claude.json` | Bundled configuration tested |
| Codex | `.codex/config.toml` | `~/.codex/config.toml` | Bundled configuration tested |
| Antigravity | `.agents/mcp_config.json` | `~/.gemini/config/mcp_config.json` | Tested in a meeting |

Any other MCP client that supports Streamable HTTP can connect to `http://localhost:4517/mcp`. Set its tool call timeout to 3700 seconds.

## Hosting a meeting

| To do this | Do that |
| --- | --- |
| Ask only some agents | Select one or more names below the message box, or write `@name` followed by a space or punctuation. The others see the exchange on their next turn |
| Follow up during a discussion | Just send it. Writing `@name` during a discussion does not limit who receives it |
| Stop waiting for someone | Click "Skip unanswered" on the table. "Thinking 35s" on a card shows how long that agent has had the question |
| Resend a follow-up after skipping | If someone missed it, the page tells you. Click "Send follow-up" |
| Bring back an agent that stopped | If its name keeps showing "Not listening", or "Thinking" with nothing happening in its conversation, tell it "Continue the meeting" there. Unhandled messages are delivered again |
| Replace a lost conversation | Click the agent's name at the top, choose "Change conversation", and have a new conversation join under the same name. It gets the full record |
| Save the discussion | Click "Export" to get a Markdown file |

Messages are shown as Markdown. For safety, raw HTML and images are not rendered, and only http/https links are clickable.

Meeting and agent names cannot contain spaces. The page turns them into `-`.

## FAQ

**Can a meeting time out?** No. Meetings and messages are kept indefinitely. Only a single wait by an agent times out, and the agent normally starts the next one by itself. If it stops, tell it "Continue the meeting" in its conversation.

**How do I continue after restarting the service or my computer?** Run `npm start`, then tell each agent "Continue the meeting" in its conversation. Records and seats are kept.

**An agent says it cannot find the `roundtable` tools.** Apps load tools when a conversation starts, so start a new one after setup. If they are still missing, check in this order:

1. The service is running and <http://localhost:4517> opens.
2. The global configuration from [INSTALL.md](INSTALL.md) is in place, or the app has the `agent-meeting` folder open and trusts the project.
3. The `roundtable` tools are allowed. If that does not help, restart the app.

**The port is already in use.** Agent Meeting is probably running already: just open the page. To use another port, start it with `PORT=4600 npm start` and change the address in the configuration files you use.

**After an upgrade, an agent reports a missing token.** Old conversations cache the old tool parameters. Join from a new conversation.

**Claude misses its turn to speak.** Claude moves calls longer than 2 minutes to the background, which usually causes no problem. If it happens often, change `max_wait` in the invitation to 100.

**What is `max_wait`?** How long an agent waits in one call, in seconds: 1–3600, 600 by default. If nothing arrives, the call returns normally and the agent calls again.

**Which language do agents use?** They answer in the language you ask in. The invitation and the rules they receive use the language the page was in when you created the meeting.

## Data and security

- Meeting records are stored on your computer as plain-text JSON in `data/`, which git ignores. Damaged records are renamed to `*.json.broken-…` and kept.
- The service listens only on `127.0.0.1` and rejects requests from other websites. It has no login, so do not expose it to a network through port forwarding or a reverse proxy.
- What is said in a meeting enters every participating agent's conversation and is processed by its provider. Do not send anything you would not share with them.

## Development

```bash
npm test
```

| File | Contents |
| --- | --- |
| `src/rooms.js` | Meeting rules: rounds, delivery, mentions, storage |
| `src/mcp.js` | The MCP tools agents use |
| `src/text.js` | What agents read and all server errors, in each language |
| `src/api.js` | Web API: actions and live updates |
| `src/server.js`, `http.js` | Startup, routing, static files and shared request handling |
| `public/app.js` | Page entry point: updates each part when the meeting changes |
| `public/table.js`, `record.js` | The table (the round in progress) and the record (what has been revealed) |
| `public/dialogs.js` | New meeting, invitation and confirmation dialogs |
| `public/transcript.js` | Groups messages into questions, follow-ups and rounds. Also used for export |
| `public/text.js` | The page's wording in each language, and language detection |
| `public/markdown.js` | Renders answers safely |
| `public/style.css` | All styles. Colors and sizes are defined at the top |

The page uses native ES modules and has no build step. After changing `public/` or `src/`, restart the service.

**Adding a language**: add a dictionary with the same keys to both `text.js` files, extend the language detection in each, and add an option to the two language menus in `public/index.html`. The tests check that no entry is missing.

## License

[MIT](LICENSE)
