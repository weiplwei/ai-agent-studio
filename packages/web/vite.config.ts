import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig(({ mode }) => {
  const isSingle = mode === 'singlefile';
  return {
    plugins: isSingle ? [react(), viteSingleFile()] : [react()],
    server: {
      port: 5173,
      proxy: {
        '/api': 'http://127.0.0.1:4318',
        '/ws': {
          target: 'ws://127.0.0.1:4318',
          ws: true,
        },
      },
    },
    build: {
      outDir: isSingle ? 'dist-single' : 'dist',
      emptyOutDir: true,
      copyPublicDir: !isSingle,
      sourcemap: false,
      rollupOptions: isSingle
        ? undefined
        : {
            output: {
              manualChunks: {
                react: ['react', 'react-dom'],
                extapps: ['@modelcontextprotocol/ext-apps'],
              },
            },
          },
    },
  };
});
