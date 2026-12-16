import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { TEXT, say, sayLog } from './text.js';

const ROOM_RE = /^[\p{L}\p{N}_-]{1,40}$/u;
// How the host is identified in saved messages, in every language. An identifier,
// not wording: changing it would orphan the messages in existing files.
export const HOST = '主持人';
const RESERVED_RE = /^host$/i; // what agents see instead, in English meetings
const newId = () => randomBytes(4).toString('hex'); // short enough for a model to copy reliably
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

// Carries a key from text.js, because the reader's language is only known where
// the error is sent: the host's page and the agents can use different ones.
export class RoomError extends Error {
  constructor(key, params, details) {
    super(say('en', key, params));
    this.key = key;
    this.params = params;
    this.details = details;
  }

  in(lang) {
    return say(lang, this.key, this.params);
  }
}

// `@name` counts only when delimited: not inside an email, path or code, and
// followed by whitespace or punctuation. "@Claude2" never means "Claude".
const FENCE_RE = /^ {0,3}(`{3,}|~{3,})[^\n]*(?:\n[\s\S]*?^ {0,3}\1[`~]*[ \t]*$|[\s\S]*)/gm; // unclosed runs to the end
const CODE_RE = /(?<!`)(`+)(?!`)[\s\S]*?(?<!`)\1(?!`)/g;
const MENTION_RE = /(?<![\w.+\-/@])@([\p{L}\p{N}_-]+)(?=$|\s|[,;:!?)\]]|\.(?:\s|$)|[，。、；：！？）】」』”…])/gu;

function mentions(text) {
  return [...new Set([...text.replace(FENCE_RE, ' ').replace(CODE_RE, ' ').matchAll(MENTION_RE)].map((m) => m[1]))];
}

// One JSON file per room. A "round" is blind: answers stay hidden until every
// expected agent has spoken (or the host closes the round).
export class Rooms extends EventEmitter {
  constructor(dir) {
    super();
    this.setMaxListeners(0);
    this.dir = dir;
    this.rooms = new Map();
    this.waiting = new Map(); // "room/agent" -> number of open waits
    fs.mkdirSync(dir, { recursive: true });
    for (const f of fs.readdirSync(dir)) {
      if (!f.endsWith('.json')) continue;
      const room = this.#load(f);
      if (room) this.rooms.set(room.id, room);
    }
  }

  // A bad file must not stop the other meetings: it is renamed, never deleted.
  #load(f) {
    const file = path.join(this.dir, f);
    let body;
    try {
      body = fs.readFileSync(file, 'utf8');
    } catch (err) {
      console.warn(sayLog('fileUnreadable', { file: f, reason: err.message }));
      return null;
    }
    try {
      const room = JSON.parse(body);
      if (!isObject(room) || !ROOM_RE.test(room.id) || !isObject(room.agents) || !Array.isArray(room.messages)) {
        throw new Error(sayLog('missingFields'));
      }
      if (`${room.id}.json`.normalize() !== f.normalize()) {
        console.warn(sayLog('fileMisnamed', { file: f, room: room.id }));
        return null;
      }
      if (room.round) room.round.id ??= newId(); // saved by an older version
      if (!Object.hasOwn(TEXT, room.lang)) room.lang = 'zh'; // older versions were Chinese only
      return room;
    } catch (err) {
      const aside = `${f}.broken-${Date.now()}`;
      fs.renameSync(file, path.join(this.dir, aside));
      console.warn(sayLog('fileBroken', { file: f, aside, reason: err.message }));
      return null;
    }
  }

  // `lang` is what the agents are addressed in, for the whole meeting.
  create(id, lang = 'en') {
    if (!ROOM_RE.test(id)) throw new RoomError('badRoomName');
    // The file check also catches names that differ only by case, and skipped files.
    if (this.rooms.has(id) || fs.existsSync(path.join(this.dir, `${id}.json`))) throw new RoomError('roomExists', { room: id });
    const room = { id, lang, createdAt: new Date().toISOString(), ended: false, agents: {}, messages: [], round: null };
    this.rooms.set(id, room);
    this.#save(room);
    return room;
  }

  get(id) {
    const room = this.rooms.get(id);
    if (!room) throw new RoomError('noRoom', { room: id });
    return room;
  }

  // Returns the token that proves ownership of the name. Until it is first used
  // the name can be joined again, because the reply may have been lost.
  join(id, name, token) {
    const room = this.get(id);
    if (room.ended) throw new RoomError('meetingEnded');
    if (!ROOM_RE.test(name) || name === HOST || name in {}) throw new RoomError('badName');
    let agent = room.agents[name];
    if (!agent && RESERVED_RE.test(name)) throw new RoomError('badName');
    if (agent?.token && token === agent.token) return token;
    if (agent && token) throw new RoomError('staleToken', { name });
    if (agent?.claimed) {
      throw new RoomError('nameTaken', { name });
    }
    if (!agent) {
      agent = room.agents[name] = { read: 0, delivered: 0 };
      const r = room.round;
      if (r && r.number === 1 && !r.targeted) r.expected.push(name);
    }
    agent.token = newId();
    this.#save(room);
    return agent.token;
  }

  // Host gives a name to a new conversation: the old token stops working and the
  // next join gets the whole history, including what the name itself said.
  release(id, name) {
    const room = this.get(id);
    if (room.ended) throw new RoomError('meetingEnded');
    if (!Object.hasOwn(room.agents, name)) throw new RoomError('noAgent', { name });
    room.agents[name] = { read: 0, delivered: 0, replay: true };
    this.#save(room);
  }

  // Host speaks. Opens a discussion when none is running, otherwise the message
  // is picked up by the agents in the next round. `to` (or a mention in the
  // text) limits a new discussion to those agents.
  ask(id, text, rounds = 2, { to = [], confirmed = false } = {}) {
    const room = this.get(id);
    if (room.ended) throw new RoomError('meetingEnded');
    if (room.round) {
      if (to.length) throw new RoomError('targetMidway');
      this.#push(room, HOST, text, { followUp: true });
      return this.#save(room);
    }
    const all = Object.keys(room.agents);
    if (!all.length) throw new RoomError('noAgents');
    const named = to.length ? to : mentions(text);
    const tagged = all.filter((n) => named.includes(n));
    const unknown = named.filter((n) => !all.includes(n));
    if (unknown.length && (to.length || !confirmed)) {
      throw new RoomError('unknownAgents', { unknown, tagged }, { unknown });
    }
    const targeted = tagged.length > 0;
    this.#push(room, HOST, text, targeted ? { to: tagged } : {});
    this.#openRound(room, {
      number: 1,
      total: targeted ? 1 : rounds,
      targeted,
      expected: targeted ? tagged : all,
    });
    this.#save(room);
  }

  // Deliver the follow-ups that a skipped last round left behind.
  resume(id) {
    const room = this.get(id);
    if (room.ended || room.round || !room.missed?.length) throw new RoomError('nothingMissed');
    this.#openExtraRound(room, room.missed);
    this.#save(room);
  }

  // `turn` comes from wait(). Repeating one that was accepted is harmless, so a
  // speak whose reply was lost can be retried at any time.
  speak(id, name, token, turn, text) {
    const room = this.get(id);
    const agent = this.#agent(room, name, token);
    if (!turn) throw new RoomError('noTurn');
    if (agent.submitted?.includes(turn)) return { duplicate: true };
    if (room.ended) throw new RoomError('meetingEnded');
    if (turn !== room.round?.id) throw new RoomError('wrongTurn');
    if (!this.#owes(room, name)) throw new RoomError('notYourTurn');
    if (agent.deliveredRound !== room.round.number) {
      throw new RoomError('readFirst');
    }
    (agent.submitted ??= []).push(turn);
    delete agent.replay;
    agent.read = agent.delivered;
    room.round.answers[name] = text;
    if (room.round.expected.every((n) => n in room.round.answers)) this.#closeRound(room);
    this.#save(room);
    return { duplicate: false };
  }

  // Host stops waiting for silent agents. Never continues by itself: undelivered
  // follow-ups are reported in `missed` and the host may resume().
  skip(id) {
    const room = this.get(id);
    if (!room.round) throw new RoomError('noDiscussion');
    this.#closeRound(room, true);
    this.#save(room);
  }

  end(id) {
    const room = this.get(id);
    if (room.round) this.#reveal(room);
    room.round = null;
    room.missed = [];
    room.ended = true;
    this.#save(room);
  }

  // Resolves when it is this agent's turn, the meeting ends, or maxWait passes.
  // Unread messages are only marked read on speak(), so a lost reply is resent.
  // 'replaced' means the host gave the name to another conversation meanwhile.
  wait(id, name, token, maxWaitSec, signal) {
    const room = this.get(id);
    if (!room.ended) this.#agent(room, name, token);
    const ready = () => this.#poll(room, name, token);
    const now = ready();
    if (now) {
      this.emit('change', id); // the turn was just taken
      return Promise.resolve(now);
    }

    const key = `${id}/${name}`;
    this.waiting.set(key, (this.waiting.get(key) ?? 0) + 1);
    this.emit('change', id);
    return new Promise((resolve) => {
      let done = false;
      const finish = (result) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        this.off('change', onChange);
        signal?.removeEventListener('abort', onAbort);
        this.waiting.set(key, this.waiting.get(key) - 1);
        resolve(result);
        this.emit('change', id);
      };
      const onChange = (changed) => {
        if (changed !== id) return;
        const result = ready();
        if (result) finish(result);
      };
      const onAbort = () => finish({ status: 'aborted' });
      const timer = setTimeout(() => finish({ status: 'timeout' }), maxWaitSec * 1000);
      this.on('change', onChange);
      signal?.addEventListener('abort', onAbort);
      if (signal?.aborted) onAbort();
    });
  }

  // Newest first. Files saved by older versions have no createdAt.
  list() {
    return [...this.rooms.values()].map((room) => ({
      id: room.id,
      ended: room.ended,
      active: Boolean(room.round),
      createdAt: room.createdAt ?? room.messages[0]?.at ?? null,
      topic: room.messages.find((m) => m.from === HOST)?.text.trim().split('\n')[0].slice(0, 80) ?? null,
    })).sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
  }

  view(id) {
    const room = this.get(id);
    return {
      id,
      lang: room.lang,
      ended: room.ended,
      messages: room.messages,
      round: room.round && {
        number: room.round.number,
        total: room.round.total,
        extra: Boolean(room.round.extra),
        expected: room.round.expected,
        answered: Object.keys(room.round.answers), // who, never what: answers are still hidden
      },
      missed: room.missed ?? [],
      agents: Object.keys(room.agents).map((name) => ({
        name,
        state: this.#owes(room, name)
          ? room.agents[name].deliveredRound === room.round.number ? 'thinking' : 'pending'
          : this.waiting.get(`${id}/${name}`) > 0 ? 'waiting'
          : room.round && name in room.round.answers ? 'answered' : 'away',
        since: this.#owes(room, name) && room.agents[name].deliveredRound === room.round.number
          ? room.agents[name].deliveredAt : undefined,
      })),
    };
  }

  #poll(room, name, token) {
    if (room.ended) return { status: 'ended' };
    const agent = room.agents[name];
    if (agent.token !== token) return { status: 'replaced' };
    if (!this.#owes(room, name)) return null;
    agent.delivered = room.messages.length;
    if (agent.deliveredRound !== room.round.number) agent.deliveredAt = new Date().toISOString();
    agent.deliveredRound = room.round.number;
    this.#write(room);
    return {
      status: 'your_turn',
      turn: room.round.id,
      round: room.round.number,
      total: room.round.total,
      extra: Boolean(room.round.extra),
      messages: room.messages.slice(agent.read).filter((m) => agent.replay || m.from !== name),
    };
  }

  #agent(room, name, token) {
    const agent = Object.hasOwn(room.agents, name) ? room.agents[name] : null;
    if (!agent || (!agent.token && !token)) throw new RoomError('notJoined', { name });
    if (!token) throw new RoomError('noToken');
    if (agent.token !== token) throw new RoomError('staleToken', { name });
    if (!agent.claimed) {
      agent.claimed = true;
      this.#write(room);
    }
    return agent;
  }

  #owes(room, name) {
    const r = room.round;
    return Boolean(r && r.expected.includes(name) && !(name in r.answers));
  }

  #reveal(room) {
    const { number, total, extra, expected, answers } = room.round;
    const round = { number, total, ...(extra && { extra }) };
    for (const n of expected) {
      if (n in answers) this.#push(room, n, answers[n], { round });
    }
  }

  // `opened` marks where follow-ups start: host messages from there on were sent
  // while this discussion (or extra round) was already running.
  #openRound(room, round) {
    room.missed = [];
    room.round = { ...round, id: newId(), opened: room.messages.length, answers: {} };
  }

  #openExtraRound(room, expected) {
    this.#openRound(room, { number: 1, total: 1, targeted: true, extra: true, expected });
  }

  #closeRound(room, skipped = false) {
    this.#reveal(room);
    const r = room.round;
    for (const n of r.expected) delete room.agents[n].deliveredRound;
    if (r.number < r.total) {
      room.round = { ...r, id: newId(), number: r.number + 1, expected: r.targeted ? r.expected : Object.keys(room.agents), answers: {} };
      return;
    }
    const missed = r.expected.filter((n) => room.messages
      .slice(Math.max(room.agents[n].delivered, r.opened ?? 0))
      .some((m) => m.from === HOST));
    room.round = null;
    room.missed = skipped ? missed : [];
    if (!skipped && missed.length) this.#openExtraRound(room, missed);
  }

  #push(room, from, text, extra = {}) {
    room.messages.push({ from, text, at: new Date().toISOString(), ...extra });
  }

  #write(room) {
    const file = path.join(this.dir, `${room.id}.json`);
    fs.writeFileSync(file + '.tmp', JSON.stringify(room, null, 2));
    fs.renameSync(file + '.tmp', file);
  }

  #save(room) {
    this.#write(room);
    this.emit('change', room.id);
  }
}
