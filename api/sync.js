// Trip sync: keeps everyone's 打卡 stamps, plan changes and ♡ list the same on every phone.
// Runs on Vercel. Needs an Upstash Redis database connected to the project. No sign-in: each phone picks a name once.
const crypto = require('crypto');
const PEOPLE = ['Jason', 'Stephanie'];
const ORIGINS = ['https://orangelasagna.github.io'];
const LOG_MAX = 300, LOG_SEND = 60;

function db() {
  const e = process.env, pick = re => { const k = Object.keys(e).find(n => re.test(n) && e[n]); return k && e[k]; };
  const url = pick(/(KV_REST_API_URL|REDIS_REST_URL)$/), token = pick(/(KV_REST_API_TOKEN|REDIS_REST_TOKEN)$/);
  return url && token ? { url: url.replace(/\/$/, ''), token } : null;
}
async function redis(d, cmds) {
  const r = await fetch(d.url + '/pipeline', { method: 'POST', headers: { Authorization: 'Bearer ' + d.token, 'Content-Type': 'application/json' }, body: JSON.stringify(cmds) });
  if (!r.ok) throw new Error('database ' + r.status);
  return (await r.json()).map(x => { if (x.error) throw new Error(x.error); return x.result; });
}
// newest change to each item wins, whatever order the phones send them in
const LUA = `local ops=cjson.decode(ARGV[1]);local n=0
for _,o in ipairs(ops) do local cur=redis.call('HGET',KEYS[1],o.k)
 if not cur or cjson.decode(cur).at<o.at then redis.call('HSET',KEYS[1],o.k,o.s);n=n+1
  if o.l then local i=redis.call('INCR',KEYS[4]);redis.call('RPUSH',KEYS[2],i..'|'..o.l) end end end
if n>0 then redis.call('LTRIM',KEYS[2],-${LOG_MAX},-1);redis.call('INCR',KEYS[3]) end
return n`;
// one name, one phone: cq:bind holds name -> phone id. A name is freed by its own phone or by Jason's phone.
// TRIP_CODE is only for Jason to move his own name to a new phone.
const JOIN = `local h=redis.call('HGET',KEYS[1],ARGV[2]);if h and h~=ARGV[1] and ARGV[3]~='1' then return 0 end
local a=redis.call('HGETALL',KEYS[1]);for i=1,#a,2 do if a[i+1]==ARGV[1] and a[i]~=ARGV[2] then redis.call('HDEL',KEYS[1],a[i]) end end
redis.call('HSET',KEYS[1],ARGV[2],ARGV[1]);return 1`;
const UNBIND = `local h=redis.call('HGET',KEYS[1],ARGV[2]);if h~=ARGV[1] and redis.call('HGET',KEYS[1],'Jason')~=ARGV[1] then return 0 end
redis.call('HDEL',KEYS[1],ARGV[2]);return 1`;
const same = (a, b) => { const h = s => crypto.createHash('sha256').update(String(s)).digest(); return crypto.timingSafeEqual(h(a), h(b)); };
const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const PODS = ['Early morning', 'Morning', 'Afternoon', 'Evening', 'Night'];

function clean(o, now) {
  if (!o || typeof o.k !== 'string' || !Number.isFinite(o.at) || !PEOPLE.includes(o.by)) return null;
  const m = /^(?:([\w.-]{1,24})\|([st]):([\w-]{1,40})|w:(\d{1,5}))$/.exec(o.k); if (!m) return null;
  let v;
  if (m[2] === 's') {
    if (o.v && o.v.x) v = { x: 1 };
    else if (o.v && int(o.v.d, 1, 5) && Number.isFinite(o.v.o) && PODS.includes(o.v.p) && int(o.v.r, 0, 99999)) v = { d: o.v.d, o: o.v.o, p: o.v.p, r: o.v.r };
    else return null;
  } else v = o.v ? 1 : 0;
  const at = Math.min(Math.round(o.at), now);
  const log = { k: o.k, at, by: o.by, a: String(o.a || '').slice(0, 10), r: int(o.r, 0, 99999) ? o.r : 0, d: int(o.d, 0, 5) ? o.d : 0, fd: int(o.fd, 0, 5) ? o.fd : 0 };
  return { k: o.k, at, s: JSON.stringify({ v, at, by: o.by }), l: o.q ? undefined : JSON.stringify(log) };
}

module.exports = async (req, res) => {
  const origin = req.headers.origin;
  if (ORIGINS.includes(origin)) { res.setHeader('Access-Control-Allow-Origin', origin); res.setHeader('Vary', 'Origin'); }
  res.setHeader('Cache-Control', 'no-store');
  const d = db();
  if (req.method === 'GET') return res.status(200).json({ service: 'trip sync', database: !!d, tripCode: (process.env.TRIP_CODE || '').trim().length >= 10 ? 'set' : 'missing' });
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
  if (!d) return res.status(503).json({ error: 'setup' });
  let b; try { b = typeof req.body === 'string' ? JSON.parse(req.body) : req.body; } catch (e) { b = null; }
  if (!b || typeof b !== 'object') return res.status(400).json({ error: 'bad request' });
  try {
    const dev = /^[a-f0-9]{24}$/.test(b.dev) ? b.dev : null, B = 'cq:bind';
    if (!dev) return res.status(400).json({ error: 'bad request' });
    if (b.people) { const [a] = await redis(d, [['HGETALL', B]]), t = []; for (let i = 0; i < a.length; i += 2) if (a[i + 1] !== dev && PEOPLE.includes(a[i])) t.push(a[i]); return res.status(200).json({ taken: t }); }
    if (b.unbind) { if (!PEOPLE.includes(b.unbind)) return res.status(400).json({ error: 'bad request' });
      const [ok] = await redis(d, [['EVAL', UNBIND, '1', B, dev, b.unbind]]); return res.status(ok ? 200 : 403).json(ok ? { ok: true } : { error: 'only Jason' }); }
    if (!PEOPLE.includes(b.who)) return res.status(400).json({ error: 'bad request' });
    if (b.join) {
      let move = false;
      if (b.code != null) { const code = (process.env.TRIP_CODE || '').trim(); move = b.who === 'Jason' && code.length >= 10 && same(String(b.code).trim(), code); if (!move) { await new Promise(r => setTimeout(r, 1000)); return res.status(401).json({ error: 'code' }); } }
      const [ok] = await redis(d, [['EVAL', JOIN, '1', B, dev, b.who, move ? '1' : '0']]); if (!ok) return res.status(409).json({ error: 'taken' });
    }
    const [holder, rev0] = await redis(d, [['HGET', B, b.who], ['GET', 'cq:rev']]); if (holder !== dev) return res.status(409).json({ error: 'unbound' });
    const now = Date.now(), ver = String(b.ver || ''), ops = (Array.isArray(b.ops) ? b.ops.slice(0, 200) : []).map(o => clean(o, now)).filter(Boolean);
    const K = ['cq:fields', 'cq:log', 'cq:rev', 'cq:seq'];
    if (ops.length) await redis(d, [['EVAL', LUA, '4', ...K, JSON.stringify(ops)]]);
    else if (b.rev != null && +(rev0 || 0) === b.rev) return res.status(200).json({ now, rev: b.rev, same: true });
    const [rev, flat, log] = await redis(d, [['GET', K[2]], ['HGETALL', K[0]], ['LRANGE', K[1], String(-LOG_SEND), '-1']]);
    const fields = {}; for (let i = 0; i < flat.length; i += 2) if (flat[i].startsWith(ver + '|') || flat[i].startsWith('w:')) fields[flat[i]] = JSON.parse(flat[i + 1]);
    return res.status(200).json({ now, rev: +(rev || 0), fields, log: log.map(x => { const c = x.indexOf('|'); return { n: +x.slice(0, c), ...JSON.parse(x.slice(c + 1)) }; }) });
  } catch (e) { console.error(e); return res.status(502).json({ error: 'database' }); }
};
