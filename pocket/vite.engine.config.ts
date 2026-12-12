import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import repoPackageJson from '../package.json' with { type: 'json' };

export default defineConfig({
  root: resolve(import.meta.dirname, '..'),
  define: {
    'import.meta.env.PROD': JSON.stringify(true),
    'import.meta.env.DEV': JSON.stringify(false),
    'import.meta.env.MODE': JSON.stringify('production'),
    'import.meta.env.VERSION': JSON.stringify(repoPackageJson.version),
    'import.meta.env.BUILD_ID': JSON.stringify('pocket'),
    'import.meta.env.GRAPHICS_VERSION': JSON.stringify('0.0.0'),
    'import.meta.env.VITE_API_URL': JSON.stringify('same-origin'),
    'import.meta.env.VITE_SERVER_STORAGE': JSON.stringify('true'),
    'import.meta.env.VITE_FARO_INGEST_ENDPOINT': JSON.stringify(''),
    'import.meta.env.URL': JSON.stringify(''),
    'import.meta.env.DEPLOY_URL': JSON.stringify(''),
    'import.meta.env.DEPLOY_PRIME_URL': JSON.stringify(''),
    'import.meta.env.COMMIT_REF': JSON.stringify(''),
    'import.meta.env.HEAD': JSON.stringify(''),
  },
  ssr: {
    noExternal: true,
    target: 'node',
  },
  build: {
    emptyOutDir: true,
    minify: false,
    outDir: resolve(import.meta.dirname, 'build'),
    ssr: resolve(import.meta.dirname, 'game-engine-worker.ts'),
    target: 'node24',
    rolldownOptions: {
      external: [/^node:/u],
      output: {
        entryFileNames: 'game-engine-worker.mjs',
        format: 'es',
      },
    },
  },
});
