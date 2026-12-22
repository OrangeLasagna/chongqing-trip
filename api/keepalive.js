// Runs once a day (see vercel.json). A free Upstash database is removed after weeks without use,
// so this leaves a timestamp in it. It never touches the trip data. Safe to delete after the trip.
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const e = process.env, pick = re => { const k = Object.keys(e).find(n => re.test(n) && e[n]); return k && e[k]; };
  const url = pick(/(KV_REST_API_URL|REDIS_REST_URL)$/), token = pick(/(KV_REST_API_TOKEN|REDIS_REST_TOKEN)$/);
  if (!url || !token) return res.status(503).json({ awake: false, error: 'setup' });
  try {
    const r = await fetch(url.replace(/\/$/, '') + '/pipeline', { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify([['GET', 'cq:awake'], ['SET', 'cq:awake', new Date().toISOString()]]) });
    const [last, now] = await r.json();
    if (!r.ok || now.error) throw new Error('database ' + r.status);
    return res.status(200).json({ awake: true, before: last.result });
  } catch (err) { console.error(err); return res.status(502).json({ awake: false, error: 'database' }); }
};
