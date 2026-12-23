import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const dependency = createRequire(import.meta.url);

export default defineConfig({
  plugins: [react(), {
    // The tracker URL is private. Serve Leaflet ourselves rather than load
    // a third party's script into a document with access to the link.
    name: 'tracker-leaflet',
    apply: 'build',
    buildStart() {
      for (const file of ['leaflet.js','leaflet.css','images/layers.png','images/layers-2x.png','images/marker-icon.png']) {
        this.emitFile({ type:'asset', fileName:'tracker-lib/' + file,
          source:readFileSync(dependency.resolve('leaflet/dist/' + file)) });
      }
      this.emitFile({type:'asset', fileName:'tracker-lib/LICENSE.txt',
        source:readFileSync(dependency.resolve('leaflet/LICENSE'))});
    }
  }],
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
