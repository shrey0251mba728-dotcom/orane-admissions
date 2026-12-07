import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import handler from './api/enquiries.js';

const assets = {
  '/': ['index.html', 'text/html'],
  '/app.js': ['app.js', 'text/javascript'],
  '/catalog.js': ['catalog.js', 'text/javascript'],
  '/styles.css': ['styles.css', 'text/css']
};
createServer(async (req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname;
  if (path === '/api/enquiries') return handler(req, res);
  const asset = Object.hasOwn(assets, path) && assets[path];
  if (!asset) return res.writeHead(404).end();
  try {
    const contents = await readFile(new URL(asset[0], import.meta.url));
    res.writeHead(200, { 'Content-Type': asset[1] + '; charset=utf-8' });
    res.end(contents);
  } catch {
    res.writeHead(500).end();
  }
}).listen(Number(process.env.PORT || 3000), '127.0.0.1', function () {
  console.log('http://127.0.0.1:' + this.address().port);
});
