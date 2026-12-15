// Online play on a self-hosted server (Colyseus). It offers the same small "room" interface the game
// uses on claude.ai: join(name) -> { presence(patch), onPeers(fn, onError), leave() }.
export async function selfHostedRoomApi() {
  let ok = false;
  try {
    const r = await fetch('api/fc', { cache: 'no-store' });
    if (r.ok) { const j = await r.json(); ok = !!(j && j.server === 'four-corners'); }
  } catch (e) { /* not on our server */ }
  if (!ok) return null;
  const { Client } = await import('@colyseus/sdk');
  const client = new Client(location.origin);
  return {
    selfHosted: true,
    async join(name) {
      const room = await client.joinOrCreate('fc', { code: name });
      let me = room.sessionId, mine = {}, peers = [], left = false;
      const listeners = new Set(), errors = new Set();
      const snap = () => {
        const list = peers.some(p => p.peer === me) ? peers : [{ peer: me, presence: mine }, ...peers];
        return list.map(p => ({ peer: p.peer, isMe: p.peer === me, sameTab: p.peer === me, kind: 'viewer', presence: p.peer === me ? mine : (p.presence || {}) }));
      };
      const emit = () => { const s = snap(); for (const fn of listeners) { try { fn({ peers: s }); } catch (e) { console.error(e); } } };
      room.onMessage('me', id => { me = id; });
      room.onMessage('peers', list => { peers = Array.isArray(list) ? list : []; emit(); });
      room.onLeave(code => { if (left) return; for (const fn of errors) fn({ code: 'closed_' + code }); });
      return {
        name,
        presence(patch) {
          mine = Object.assign({}, mine, patch);
          for (const k of Object.keys(patch)) if (patch[k] === null) delete mine[k];
          if (!left) room.send('p', patch);
          return Promise.resolve();
        },
        onPeers(fn, onError) { listeners.add(fn); if (onError) errors.add(onError); setTimeout(() => fn({ peers: snap() }), 0); return () => { listeners.delete(fn); errors.delete(onError); }; },
        leave() { left = true; listeners.clear(); errors.clear(); return room.leave().catch(() => {}); },
      };
    },
  };
}
