import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:5000',
        changeOrigin: true
      },
      '/socket.io': {
        target: 'http://localhost:5000',
        ws: true
      },
      // Standalone live-tracker page is served by the backend.
      '/t': {
        target: 'http://localhost:5000',
        changeOrigin: true
      }
    }
  }
});
