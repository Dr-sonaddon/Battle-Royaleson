const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');

const page = path.join(__dirname, 'index.html');
const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  fs.createReadStream(page).pipe(res);
});
const wss = new WebSocketServer({ server, maxPayload: 4096 });
const rooms = new Map();
let next = 1;

wss.on('connection', (ws, req) => {
  const q = new URL(req.url, 'http://x').searchParams;
  const mod = Math.min(4, Math.max(1, parseInt(q.get('mod')) || 1));
  const key = (parseInt(q.get('oda')) || 1) % 10 + '|' + mod;
  const players = rooms.get(key) || new Map();
  rooms.set(key, players);
  if (players.size >= 100) return ws.close();
  const id = 'p' + next++;
  const size = t => [...players.values()].filter(p => p.team === t).length;
  const code = (q.get('kod') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  let team = code;
  if (!team || size(team) >= mod) {
    const open = [...players.values()].find(p => p.auto && size(p.team) < mod);
    team = !code && open ? open.team : 'T' + next;
  }
  players.set(id, { ws, team, auto: !code, state: {} });
  ws.send(JSON.stringify({ you: id, team }));
  ws.on('message', data => {
    try {
      const s = JSON.parse(data);
      if (s && typeof s === 'object') players.get(id).state = s;
    } catch {}
  });
  ws.on('error', () => {});
  ws.on('close', () => players.delete(id));
});

// Herkese yalnızca yakınındakileri ve takım arkadaşlarını gönder
setInterval(() => {
  for (const players of rooms.values()) {
    const list = [...players];
    for (const [id, me] of list) {
      if (me.ws.readyState !== 1 || me.ws.bufferedAmount > 1e6) continue;
      const near = list.filter(([other, p]) => other === id || p.team === me.team ||
        Math.hypot(p.state.x - me.state.x, p.state.z - me.state.z) < 130);
      const left = list.filter(([, p]) => p.team !== me.team && p.state.dead === false).length;
      me.ws.send(JSON.stringify({ all: near.map(([i, p]) => [i, { ...p.state, t: p.team }]), left }));
    }
  }
}, 100);

server.listen(process.env.PORT || 3000, () => console.log('Oyun hazır: http://localhost:' + (process.env.PORT || 3000)));
