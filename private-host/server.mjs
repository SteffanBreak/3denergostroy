import https from 'node:https';
import { readFile, writeFile } from 'node:fs/promises';
import { randomBytes, scryptSync, timingSafeEqual, createHmac } from 'node:crypto';

// The authentication file and TLS key belong outside the published project.
function required(name) {
  if (!process.env[name]) throw new Error('Задайте ' + name);
  return process.env[name];
}
const authFile = required('ATLAS_AUTH_FILE');
if (process.argv[2] === 'init') {
  const login = process.argv[3];
  if (!/^[a-zA-Z0-9._-]{1,64}$/.test(login || '')) throw new Error('Укажите логин из букв латиницы, цифр, точек, дефисов или подчёркиваний.');
  const password = randomBytes(24).toString('base64url');
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, 32);
  await writeFile(authFile, JSON.stringify({ login, salt: salt.toString('hex'), hash: hash.toString('hex') }), { flag: 'wx', mode: 0o600 });
  console.log('Сохраните пароль в менеджере паролей. Он показывается один раз.\n' + password);
} else {
  const { login, salt, hash } = JSON.parse(await readFile(authFile, 'utf8'));
  if (!/^[a-zA-Z0-9._-]{1,64}$/.test(login) || !/^[a-f0-9]{32}$/.test(salt) || !/^[a-f0-9]{64}$/.test(hash)) throw new Error('Некорректный файл учётной записи.');
  const html = await readFile(new URL('../sites/office-floor-atlas/dist/index.html', import.meta.url));
  const expected = Buffer.from(hash, 'hex');
  const cacheKey = randomBytes(32);
  let accepted;
  // Only cache a keyed fingerprint of a successfully verified credential.
  function authorized(header) {
    if (!/^Basic [A-Za-z0-9+/]+=*$/i.test(header) || header.length > 1024) return false;
    const fingerprint = createHmac('sha256', cacheKey).update(header).digest();
    if (accepted && timingSafeEqual(fingerprint, accepted)) return true;
    const decoded = Buffer.from(header.slice(6), 'base64').toString('utf8');
    const split = decoded.indexOf(':');
    if (split < 1 || decoded.slice(0, split) !== login) return false;
    if (!timingSafeEqual(scryptSync(decoded.slice(split + 1), Buffer.from(salt, 'hex'), 32), expected)) return false;
    accepted = fingerprint;
    return true;
  }
  const failures = new Map();
  const windowMs = 60000;
  setInterval(() => {
    for (const [ip, entry] of failures) if (entry.until <= Date.now()) failures.delete(ip);
  }, windowMs).unref();
  const server = https.createServer({
    cert: await readFile(required('ATLAS_TLS_CERT')),
    key: await readFile(required('ATLAS_TLS_KEY')),
    minVersion: 'TLSv1.2', maxHeaderSize: 8192
  }, (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Strict-Transport-Security', 'max-age=31536000');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    const ip = req.socket.remoteAddress;
    const header = req.headers.authorization || '';
    const entry = failures.get(ip);
    const recent = entry && entry.until > Date.now();
    if (recent && entry.count >= 10) {
      res.writeHead(429, { 'Retry-After': String(Math.ceil((entry.until - Date.now()) / 1000)) }); return res.end();
    }
    if (!authorized(header)) {
      if (header) failures.set(ip, recent ? { ...entry, count: entry.count + 1 } : { count: 1, until: Date.now() + windowMs });
      res.writeHead(401, { 'WWW-Authenticate': 'Basic realm="Office Atlas", charset="UTF-8"' }); return res.end();
    }
    if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405, { Allow: 'GET, HEAD' }); return res.end(); }
    if (!['/', '/index.html'].includes(req.url.split('?')[0])) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': html.length });
    res.end(req.method === 'HEAD' ? undefined : html);
  });
  server.listen(Number(process.env.PORT ?? 8443), process.env.ATLAS_BIND ?? '127.0.0.1', () => console.log('HTTPS port ' + server.address().port));
}
