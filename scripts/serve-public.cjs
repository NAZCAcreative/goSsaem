// Serves the public/ folder as plain files, for looking at prototypes without the app's sign-in. Usage: node scripts/serve-public.cjs [port]
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const root = path.resolve('public'), port = Number(process.argv[2]) || 3006;
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.webp': 'image/webp', '.png': 'image/png', '.json': 'application/json', '.css': 'text/css' };
http.createServer((request, response) => {
  let file = path.join(root, decodeURIComponent(new URL(request.url, 'http://x').pathname));
  if (!file.startsWith(root)) { response.writeHead(403).end(); return; }
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  fs.readFile(file, (error, data) => {
    if (error) { response.writeHead(404).end('not found'); return; }
    response.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' }).end(data);
  });
}).listen(port, '127.0.0.1', () => console.log('http://127.0.0.1:' + port + '/dev/clay-proto/'));
