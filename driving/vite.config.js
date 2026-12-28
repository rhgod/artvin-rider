import { defineConfig } from 'vite';

// Göreli yollar: oyun sitenin herhangi bir alt klasöründe çalışabilir.
export default defineConfig({ base: './', build: { chunkSizeWarningLimit: 6000 } });
