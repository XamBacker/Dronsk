#!/bin/zsh -f
# Place this launcher next to Dronsk.html. No network activity occurs until you run it.
set -eu
cd -- "${0:A:h}"
if [[ ! -r Dronsk.html ]]; then
  print -u2 'Положите Dronsk.html и Dronsk-Phone.command в одну папку.'
  exit 1
fi
export PATH="/usr/local/bin:/opt/homebrew/bin:${PATH}"
if ! command -v node > /dev/null; then
  print -u2 'Для запуска на Mac нужен Node.js с npm.'
  exit 1
fi
exec node - "${1:-}" <<'JS'
'use strict';
const fs = require('node:fs'), path = require('node:path');
const http = require('node:http'), os = require('node:os');
const {randomBytes} = require('node:crypto'), {gzipSync} = require('node:zlib');
const loopback = process.argv[2] === '--local-test';
const port = 8748;
const privateIP = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/;
const lan = loopback ? {address:'127.0.0.1', netmask:'255.0.0.0'} :
  Object.entries(os.networkInterfaces())
    .filter(([name]) => /^en\d+$/.test(name))
    .sort(([a],[b]) => Number(a.slice(2))-Number(b.slice(2)))
    .flatMap(([,list]) => list)
    .find(ip => !ip.internal && ip.family === 'IPv4' && ip.netmask && privateIP.test(ip.address));
if (!lan) {
  console.error('У Mac нет адреса в частной сети. Подключитесь к домашней Wi-Fi и откройте файл снова.');
  process.exit(1);
}
const addr = lan.address, host = addr+':'+port;
const ipNum = ip => ip.split('.').reduce((n, octet) => (n<<8) | Number(octet), 0);
const subnet = ip => (ipNum(ip) & ipNum(lan.netmask));
// Preserve Home Screen shortcuts across launches without granting access to
// the game directory. Test and LAN servers never share a token.
const key = loopback ? '.dronsk-test-key' : '.dronsk-phone-key';
function shortcut() {
  const fresh=randomBytes(9).toString('base64url');
  try {
    try { fs.writeFileSync(key,fresh,{flag:'wx',mode:0o600});return fresh; }
    catch (e) { if(e.code!=='EEXIST')throw e; }
    const token=fs.readFileSync(key,'utf8').trim();
    if(/^[A-Za-z0-9_-]{12}$/.test(token))return token;
  } catch {}
  console.warn('Не удалось сохранить адрес в папке игры. При следующем запуске отсканируйте код заново.');
  return fresh;
}
const route = '/'+shortcut();
const url = 'http://'+host+route;
const html = fs.readFileSync('Dronsk.html');
const compressed = gzipSync(html, {level: 4});
const icon=html.subarray(0,20000).toString().match(/apple-touch-icon"[^>]+href="([^"]+)"/)?.[1];
const manifest=Buffer.from(JSON.stringify({
  name:'Дронск',short_name:'Дронск',lang:'ru',start_url:route,scope:route,
  display:'fullscreen',background_color:'#141d36',theme_color:'#141d36',
  icons:icon?[{src:icon,sizes:'180x180',type:'image/png'}]:[]
}));

// Use npm's local QR library. The address never goes to an online QR service.
function qr(text) {
  const bases = [path.resolve(path.dirname(process.execPath), '../lib/node_modules'),
                 '/usr/local/lib/node_modules', '/opt/homebrew/lib/node_modules'];
  let QR;
  for (const base of bases) {
    try { QR = require(path.join(base,'npm/node_modules/qrcode-terminal/vendor/QRCode')); break } catch {}
  }
  if (!QR) return '';
  const q = new QR(-1,0); // level M
  q.addData(text); q.make();
  const n = q.modules.length;
  const cell = (y,x) => q.modules[y]?.[x] ? 1 : 0;
  let result = '';
  for (let y=-4; y<n+4; y+=2) {
    result += '\x1b[38;5;16;48;5;231m';
    for (let x=-4; x<n+4; x++) result += ' ▀▄█'[cell(y,x)+2*cell(y+1,x)];
    result += '\x1b[0m\n';
  }
  return result;
}
const code = qr(url);
const server = http.createServer((req, res) => {
  const ip = req.socket.remoteAddress;
  const isManifest=req.url===route+'.webmanifest';
  if (!ip || (!loopback && !privateIP.test(ip)) || subnet(ip)!==subnet(addr) ||
      req.headers.host!==host || (!isManifest&&req.url!==route) || !['HEAD','GET'].includes(req.method)) {
    res.writeHead(404, {'Cache-Control':'no-store'}); res.end(); return;
  }
  const zipped = !isManifest && /\bgzip\b/i.test(req.headers['accept-encoding'] || '');
  const body = isManifest ? manifest : zipped ? compressed : html;
  if (zipped) res.setHeader('Content-Encoding','gzip');
  res.writeHead(200, {
    'Content-Type':isManifest?'application/manifest+json':'text/html; charset=utf-8', 'Content-Length':body.length,
    'Vary':'Accept-Encoding', 'Cache-Control':'no-store', 'Referrer-Policy':'no-referrer',
    'X-Content-Type-Options':'nosniff', 'X-Frame-Options':'DENY'
  });
  res.end(req.method==='HEAD' ? undefined : body);
});
server.on('error', e => {
  console.error(e.code==='EADDRINUSE' ? 'Порт 8748 уже занят. Закройте прошлый запуск и повторите.' :
    'Не удалось открыть локальную игру. '+e.message);
  process.exit(1);
});
server.listen(port,addr,()=>{
  console.log('ДРОНСК · Подключите телефон к той же Wi-Fi, что и Mac.');
  console.log(code ? 'Наведите камеру на QR-код и откройте ссылку в Safari или Chrome.' :
                     'Введите адрес ниже в Safari или Chrome на телефоне.');
  process.stdout.write(code);
  console.log(url);
  console.log('Оставьте окно открытым. Ctrl+C завершает сеанс. Если адрес Mac не менялся, можно открыть сохранённую ссылку.');
});
process.once('SIGINT',()=>{ server.close(); server.closeAllConnections?.(); });
JS
