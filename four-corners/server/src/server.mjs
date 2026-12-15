import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineServer, defineRoom } from 'colyseus';
import { RelayRoom } from './RelayRoom.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(here, '..', 'public');
const PORT = Number(process.env.PORT) || 2567;

const server = defineServer({
  greet: false,
  rooms: {
    // Players with the same 4-letter code end up in the same room.
    fc: defineRoom(RelayRoom).filterBy(['code']),
  },
  express: (app) => {
    // Lets the game know it is running on its own server, so it uses this server for online play.
    app.get('/api/fc', (req, res) => res.json({ ok: true, server: 'four-corners' }));
    app.get('/healthz', (req, res) => res.send('ok'));
    // The built game (copied here from the client's dist folder).
    app.use(express.static(PUBLIC, { maxAge: '1h', index: 'index.html' }));
  },
});

server.listen(PORT, '0.0.0.0').then(() => console.log(`Four Corners server on http://localhost:${PORT}`));
