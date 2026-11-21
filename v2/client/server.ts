import { serve } from 'bun';
import index from './src/index.html';

const server = serve({
  routes: {
    // Logo used by the server's emails (copied to the same address by build.ts)
    '/email/logo-112.png': new Response(Bun.file('src/assets/images/logo.png')),

    // Serve index.html for all routes (SPA routing)
    '/*': index,
  },
  development: process.env.NODE_ENV !== 'production' && {
    // Enable browser hot reloading in development
    hmr: true,
    // Echo console logs from the browser to the server
    console: true,
  },
});

console.log(`Server running at ${server.url}`);
