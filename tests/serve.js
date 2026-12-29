// A tiny local web server for the game. Run it with: npm start
const http = require('http'), fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
const TYPE = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };
module.exports = port => http.createServer((req, res) => {
  let file; try { file = path.join(root, decodeURIComponent(req.url.split('?')[0])); } catch (e) { res.writeHead(400); return res.end(); }
  if (file !== root && !file.startsWith(root + path.sep)) { res.writeHead(403); return res.end(); }
  if (file.endsWith(path.sep)) file = path.join(file, 'index.html');
  fs.readFile(file, (err, data) => { res.writeHead(err ? 404 : 200, { 'content-type': TYPE[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' }); res.end(err ? 'Not found' : data); });
}).listen(port, '127.0.0.1');
if (require.main === module) { module.exports(8123); console.log('Zero Hour is running at http://localhost:8123/game/'); }
