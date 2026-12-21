import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

function localApiMiddleware() {
  return {
    name: 'local-api-middleware',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/api/')) return next();
        try {
          const { default: handler } = await import('./api/index.js');
          await handler(req, res);
        } catch (err) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ ok: false, error: err?.message || 'API error' }));
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), localApiMiddleware()],
});
