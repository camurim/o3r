import { defineConfig } from 'vite';

export default defineConfig(({ command, mode }) => {
  const envMode = process.env.O3R_BUILD_MODE;
  const effectiveMode = envMode || (command === 'serve' ? (mode === 'release' ? 'release' : 'debug') : mode);
  const isDebug = effectiveMode === 'debug';

  return {
    base: './',
    define: {
      __O3R_DEBUG__: JSON.stringify(isDebug),
    },
    server: {
      port: 5173,
      open: false,
    },
    build: {
      outDir: 'dist',
      emptyOutDir: true,
      sourcemap: isDebug,
    },
  };
});
