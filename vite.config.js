import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

function prismChatDevMiddleware() {
  return {
    name: 'prism-chat-dev-api',
    configureServer(server) {
      const env = loadEnv('development', process.cwd(), '');
      server.middlewares.use('/api/chat', async (req, res, next) => {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.end(JSON.stringify({ error: 'Method not allowed' }));
          return;
        }

        let raw = '';
        req.on('data', (chunk) => {
          raw += chunk;
        });

        req.on('end', async () => {
          try {
            const { messages } = JSON.parse(raw || '{}');
            const apiKey = env.GEMINI_API_KEY || process.env.GEMINI_API_KEY;
            const { handleChatRequest } = await import('./api/chat.js');
            const stream = await handleChatRequest({ messages }, apiKey);

            res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
            res.setHeader('Cache-Control', 'no-cache, no-transform');
            res.setHeader('Connection', 'keep-alive');

            for await (const chunk of stream) {
              const text = chunk?.text;
              if (text) {
                res.write(`data: ${JSON.stringify({ text })}\n\n`);
              }
            }
            res.write('data: [DONE]\n\n');
            res.end();
          } catch (err) {
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ error: err?.message || 'Dev chat error' }));
          }
        });
      });
    }
  };
}

export default defineConfig({
  plugins: [react(), prismChatDevMiddleware()],
  build: {
    target: 'es2020',
    cssCodeSplit: true,
    minify: 'esbuild',
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ['react', 'react-dom'],
          icons: ['lucide-react']
        }
      }
    }
  },
  server: {
    port: 3000,
    open: true
  }
});
