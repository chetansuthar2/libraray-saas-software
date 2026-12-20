import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { connectMongo } from './db.js';
import {
  getPublicConfig,
  handleApiRequest,
  loadEnvFile,
  readLocalSmtpConfig,
  sendJson,
} from './apiHandler.js';

loadEnvFile();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const PORT = Number(process.env.PORT || process.env.SMTP_SERVER_PORT || 3001);
const DIST_DIR = path.join(ROOT_DIR, 'dist');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

function tryServeStatic(urlPath, res) {
  if (!fs.existsSync(DIST_DIR)) return false;
  const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
  const safePath = path.normalize(path.join(DIST_DIR, rel));
  if (!safePath.startsWith(DIST_DIR)) return false;

  let fileToServe = safePath;
  if (!fs.existsSync(fileToServe) || fs.statSync(fileToServe).isDirectory()) {
    fileToServe = path.join(DIST_DIR, 'index.html');
  }
  if (!fs.existsSync(fileToServe)) return false;

  const ext = path.extname(fileToServe).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
  });
  fs.createReadStream(fileToServe).pipe(res);
  return true;
}

const server = http.createServer(async (req, res) => {
  const urlPath = (req.url || '/').split('?')[0];

  const handled = await handleApiRequest(req, res);
  if (handled) return;

  if (req.method === 'GET' && tryServeStatic(urlPath, res)) {
    return;
  }

  sendJson(res, 404, { ok: false, error: 'Not found' });
});

server.listen(PORT, async () => {
  const cfg = getPublicConfig(readLocalSmtpConfig());
  console.log(`[Library ERP Server] Running on http://localhost:${PORT}`);
  console.log(
    `[Library ERP Server] SMTP configured: ${cfg.configured} | enabled: ${cfg.enabled}`
  );
  await connectMongo();
});
