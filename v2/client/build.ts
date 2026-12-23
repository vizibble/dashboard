import tailwind from 'bun-plugin-tailwind';
import { rm } from 'node:fs/promises';
import path from 'node:path';

const outdir = path.join(process.cwd(), 'dist');
await rm(outdir, { recursive: true, force: true });

const entrypoints = [...new Bun.Glob('src/**/*.html').scanSync()];

const result = await Bun.build({
  entrypoints,
  outdir,
  // Absolute asset URLs, so images still load on nested routes such as /organisation/setup.
  publicPath: '/',
  plugins: [tailwind],
  loader: {
    '.png': 'file',
    '.webp': 'file',
  },
  minify: true,
  // Each route becomes its own chunk, so the first page doesn't download the whole app.
  splitting: true,
  target: 'browser',
  sourcemap: 'linked',
  env: 'BUN_PUBLIC_*',
  define: {
    'process.env.NODE_ENV': JSON.stringify('production'),
  },
});

// The server's emails link to the logo at a fixed address, so it is copied without a hashed name.
await Bun.write(path.join(outdir, 'email', 'logo-112.png'), Bun.file('src/assets/images/logo.png'));

for (const output of result.outputs) {
  console.log(` ${path.relative(process.cwd(), output.path)}  ${(output.size / 1024).toFixed(1)} KB`);
}
