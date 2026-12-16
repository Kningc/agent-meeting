// The MCP side: the three tools agents use. Replies are in the meeting's
// language (text.js); tool descriptions are in English, because clients load them
// before there is a meeting.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { z } from 'zod';
import { HOST, RoomError } from './rooms.js';
import { HEARTBEAT_MS, readJson, sendJson } from './http.js';
import { say } from './text.js';

const MAX_WAIT = 3600; // keep below the timeouts in the client configs
const DEFAULT_WAIT = 600;

function describe(result, maxWait, lang) {
  if (result.status === 'ended' || result.status === 'replaced') return say(lang, result.status);
  if (result.status !== 'your_turn') return say(lang, 'timeout', { seconds: maxWait });
  const messages = result.messages.map(({ from, to, text }) => {
    const speaker = from === HOST ? say(lang, 'host') : `Agent ${from}`;
    return `${say(lang, 'speaker', { from: speaker, to })}\n${text}`;
  });
  return [say(lang, 'yourTurn', result), ...(messages.length ? messages : [say(lang, 'noMessages')])].join('\n\n');
}

// `reply(args, lang, extra)` returns the text for the agent.
const handler = (rooms, reply) => async (args, extra) => {
  const lang = rooms.rooms.get(args.room)?.lang ?? 'en';
  const result = (text) => ({ content: [{ type: 'text', text }] });
  try {
    return result(await reply(args, lang, extra));
  } catch (err) {
    if (!(err instanceof RoomError)) throw err;
    return { ...result(err.in(lang)), isError: true };
  }
};

function buildMcp(rooms) {
  const mcp = new McpServer({ name: 'roundtable', version: '0.3.0' }, { capabilities: { logging: {} } });
  const room = z.string().describe('Meeting name');
  const name = z.string().describe('Your name in the meeting, for example Codex, Claude or Antigravity');
  // Optional in the schema, required by Rooms: clients that cached an older tool
  // list then get instructions instead of a validation error.
  const token = z.string().optional().describe('Required: the token returned by join');
  const safe = { destructiveHint: false, openWorldHint: false };

  mcp.registerTool('join', {
    description: 'Join a meeting. Then keep calling wait_for_turn to take part.',
    inputSchema: { room, name, token: token.describe('Only when rejoining: the token returned by your earlier join') },
    annotations: safe,
  }, handler(rooms, (a, lang) => say(lang, 'rules', { token: rooms.join(a.room, a.name, a.token) })));

  mcp.registerTool('wait_for_turn', {
    description: 'Wait until it is your turn to speak, and get the unread messages. Returns normally if nothing arrives within max_wait; just call it again.',
    inputSchema: {
      room,
      name,
      token,
      max_wait: z.number().int().min(1).max(MAX_WAIT).default(DEFAULT_WAIT)
        .describe(`Longest time to wait in this call, in seconds: 1-${MAX_WAIT}, default ${DEFAULT_WAIT}`),
    },
    annotations: { ...safe, readOnlyHint: true },
  }, handler(rooms, async (a, lang, extra) => {
    // Periodic traffic keeps clients with an idle limit from dropping the call.
    const progressToken = extra._meta?.progressToken;
    let ticks = 0;
    const heartbeat = setInterval(() => {
      const note = progressToken === undefined
        ? { method: 'notifications/message', params: { level: 'debug', data: 'waiting' } }
        : { method: 'notifications/progress', params: { progressToken, progress: ++ticks, message: 'Waiting for your turn' } };
      extra.sendNotification(note).catch(() => {});
    }, HEARTBEAT_MS);
    try {
      return describe(await rooms.wait(a.room, a.name, a.token, a.max_wait, extra.signal), a.max_wait, lang);
    } finally {
      clearInterval(heartbeat);
    }
  }));

  mcp.registerTool('speak', {
    description: 'Speak when it is your turn. Then call wait_for_turn again.',
    inputSchema: {
      room,
      name,
      token,
      turn: z.string().optional().describe('Required: the turn returned by wait_for_turn for this round. Keep it the same when retrying'),
      text: z.string().min(1).max(20_000),
    },
    annotations: { ...safe, idempotentHint: true },
  }, handler(rooms, (a, lang) => {
    const { duplicate } = rooms.speak(a.room, a.name, a.token, a.turn, a.text);
    return say(lang, duplicate ? 'duplicate' : 'submitted');
  }));
  return mcp;
}

export async function handleMcp(rooms, req, res) {
  if (req.method !== 'POST') return sendJson(res, 405, { error: 'POST only' });
  const body = await readJson(req);
  const mcp = buildMcp(rooms);
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  res.on('close', () => mcp.close()); // also aborts a pending wait
  await mcp.connect(transport);
  await transport.handleRequest(req, res, body);
}
