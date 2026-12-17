// A small relay room. Each player sends their "presence" (a small JSON object: their hero's position,
// the host's game state, draft picks...). The room keeps the latest one per player and sends the whole
// list to everyone about 30 times a second. The game logic stays in the browsers, exactly as in the
// claude.ai version, so the same client code works with both.
import { Room } from 'colyseus';

const MAX_PRESENCE_BYTES = 8000;

export class RelayRoom extends Room {
  maxClients = 8;
  maxMessagesPerSecond = 90;
  players = new Map();
  dirty = false;

  messages = {
    p: (client, patch) => {
      if (!patch || typeof patch !== 'object' || Array.isArray(patch)) return;
      const cur = Object.assign({}, this.players.get(client.sessionId) || {});
      for (const k of Object.keys(patch)) {
        if (patch[k] === null) delete cur[k]; else cur[k] = patch[k];
      }
      if (JSON.stringify(cur).length > MAX_PRESENCE_BYTES) return;
      this.players.set(client.sessionId, cur);
      this.dirty = true;
    },
  };

  onCreate(options) {
    this.setMetadata({ code: String(options.code || '') });
    this.clock.setInterval(() => {
      if (!this.dirty) return;
      this.dirty = false;
      this.broadcast('peers', [...this.players].map(([peer, presence]) => ({ peer, presence })));
    }, 33);
  }

  onJoin(client) {
    this.players.set(client.sessionId, {});
    this.dirty = true;
    client.send('me', client.sessionId);
  }

  onLeave(client) {
    this.players.delete(client.sessionId);
    this.dirty = true;
  }
}
