import { defineConfig } from 'vite';

// Relative base so the build works at jigm3.github.io/<repo>/ and on a custom domain.
export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 2500,
  },
});
