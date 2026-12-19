import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadServerConfig } from './server/config.js';
import { createApiHandler } from './server/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DIST_DIR = path.join(__dirname, 'dist');

const STATIC_MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.pdf': 'application/pdf',
  '.ico': 'image/x-icon',
};

function resolvePortAndHost(): { port: number; host: string } {
  const args = process.argv.slice(2);
  let cliPort: number | null = null;
  let cliHost: string | null = null;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i]!;
    if (arg === '--port' && args[i + 1]) {
      const parsed = Number.parseInt(args[i + 1]!, 10);
      if (Number.isInteger(parsed) && parsed > 0) cliPort = parsed;
      i++;
    } else if (arg.startsWith('--port=')) {
      const parsed = Number.parseInt(arg.slice('--port='.length), 10);
      if (Number.isInteger(parsed) && parsed > 0) cliPort = parsed;
    } else if (arg === '--host' && args[i + 1]) {
      cliHost = args[i + 1]!.trim();
      i++;
    } else if (arg.startsWith('--host=')) {
      cliHost = arg.slice('--host='.length).trim();
    }
  }

  const envPort = Number.parseInt(process.env.PORT || '3000', 10);
  const port = cliPort ?? (Number.isInteger(envPort) && envPort > 0 ? envPort : 3000);
  const host = cliHost || process.env.HOST?.trim() || '0.0.0.0';
  return { port, host };
}

async function startServer(): Promise<void> {
  const config = loadServerConfig();
  const { port, host } = resolvePortAndHost();
  const handleApi = createApiHandler();

  const useStaticDist =
    process.env.NODE_ENV === 'production' && fs.existsSync(path.join(DIST_DIR, 'index.html'));

  let viteMiddleware:
    | ((req: http.IncomingMessage, res: http.ServerResponse, next?: (err?: unknown) => void) => void)
    | null = null;

  if (!useStaticDist) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
      plugins: [
        {
          name: 'paisapilot-disable-hmr-ws',
          transform(code: string, id: string) {
            if (id.includes('vite/dist/client/client.mjs')) {
              return code.replace(
                'transport.connect(handleMessage);',
                '/* HMR WebSocket disabled */'
              );
            }
            return null;
          },
        },
      ],
    });
    viteMiddleware = vite.middlewares as unknown as (
      req: http.IncomingMessage,
      res: http.ServerResponse,
      next?: (err?: unknown) => void
    ) => void;
  }

  const server = http.createServer(async (req, res) => {
    try {
      const handled = await handleApi(req, res);
      if (handled) return;

      const parsedUrl = new URL(req.url ?? '/', 'http://localhost');
      const pathname = parsedUrl.pathname;

      if (pathname === '/favicon.ico' && (req.method === 'GET' || req.method === 'HEAD')) {
        res.writeHead(204, { 'Cache-Control': 'public, max-age=86400' });
        res.end();
        return;
      }

      if (viteMiddleware) {
        viteMiddleware(req, res);
        return;
      }
      const relPath = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
      const candidatePath = path.resolve(DIST_DIR, relPath);

      if (candidatePath === DIST_DIR || candidatePath.startsWith(DIST_DIR + path.sep)) {
        const targetFile =
          fs.existsSync(candidatePath) && fs.statSync(candidatePath).isFile()
            ? candidatePath
            : path.join(DIST_DIR, 'index.html');

        if (fs.existsSync(targetFile)) {
          const ext = path.extname(targetFile).toLowerCase();
          const contentType = STATIC_MIME_TYPES[ext] ?? 'application/octet-stream';
          res.writeHead(200, { 'Content-Type': contentType });
          if (req.method === 'HEAD') {
            res.end();
          } else {
            fs.createReadStream(targetFile).pipe(res);
          }
          return;
        }
      }

      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
    } catch {
      if (!res.headersSent) {
        res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: 'Internal server error.' }));
      }
    }
  });

  server.listen(port, host, () => {
    console.log(
      `[PaisaPilot] Listening on http://${host}:${port} (model=${config.modelName}, key=${config.hasApiKey ? 'configured' : 'missing'})`
    );
  });

  const shutdown = (signal: string) => {
    console.log(`[PaisaPilot] Received ${signal}, shutting down gracefully...`);
    server.close(() => {
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 5000).unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

void startServer();
