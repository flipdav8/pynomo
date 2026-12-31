import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// `vite build` makes one index.html that also works when opened from disk.
export default defineConfig({
  base: './',
  plugins: [
    { name: 'mathjax-version', enforce: 'pre', resolveId: (id) => (/components\/version\.js$/.test(id) ? new URL('src/shims/mathjax-version.js', import.meta.url).pathname : null) },
    preact(), viteSingleFile(),
  ],
  server: { fs: { allow: ['..'] } },
  build: { target: 'es2022', chunkSizeWarningLimit: 4000 },
  test: { include: ['test/**/*.test.js'], environment: 'node' },
});
