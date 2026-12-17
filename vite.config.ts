import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'
import { defineConfig, loadEnv } from 'vite'
import type { IncomingMessage, ServerResponse } from 'node:http'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  if (process.env.TAURI_ENV_PLATFORM === 'android') {
    const missing = ['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY', 'VITE_HISTORY_SUPABASE_URL', 'VITE_HISTORY_SUPABASE_KEY']
      .filter(name => !env[name]?.trim())
    if (missing.length) throw new Error('Missing Android configuration in .env.local: ' + missing.join(', '))
    for (const name of ['VITE_SUPABASE_URL', 'VITE_HISTORY_SUPABASE_URL']) {
      const url = new URL(env[name])
      if (url.protocol !== 'https:' || !url.hostname.endsWith('.supabase.co') || url.username || url.password)
        throw new Error('Android requires an HTTPS Supabase project URL for ' + name)
    }
  }
  return {
    plugins: [
    react(),
    babel({ presets: [reactCompilerPreset()] }),
    {
      name: 'restrict-android-api-origins',
      apply: 'build',
      transformIndexHtml() {
        if (process.env.TAURI_ENV_PLATFORM !== 'android') return
        const origins = [env.VITE_SUPABASE_URL, env.VITE_HISTORY_SUPABASE_URL].map(value => new URL(value).origin)
        return [{ tag: 'meta', injectTo: 'head-prepend', attrs: {
          'http-equiv': 'Content-Security-Policy',
          content: "connect-src 'self' ipc: http://ipc.localhost https://ipc.localhost " + origins.join(' '),
        } }]
      },
    },
    {
      name: 'storage-capacity-proxy',
      configureServer(server) {
        server.middlewares.use('/api/storage-capacity', async (req: IncomingMessage, res: ServerResponse) => {
          if (req.method !== 'GET') { res.statusCode = 405; res.end('Method not allowed'); return; }
          const token = req.headers.authorization;
          if (!token) { res.statusCode = 401; res.end(JSON.stringify({ error: 'Sign in required' })); return; }
          try {
            const response = await fetch(`${env.VITE_SUPABASE_URL}/functions/v1/storage-capacity`, {
              headers: { apikey: env.VITE_SUPABASE_ANON_KEY, Authorization: token },
            });
            res.statusCode = response.status;
            res.setHeader('Content-Type', 'application/json');
            res.end(await response.text());
          } catch { res.statusCode = 502; res.end(JSON.stringify({ error: 'Could not reach Supabase Storage service' })); }
        });
      },
    }
    ],
  };
})
