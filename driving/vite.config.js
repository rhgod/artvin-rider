import { createReadStream, existsSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

// Yayında harita verisi /map/data/ altında durur; geliştirirken aynı adresi ../map/public'ten ver.
const mapData = {
  name: 'map-data',
  configureServer(server) {
    server.middlewares.use('/map/data/', (req, res, next) => {
      const name = /^\/([\w.-]+)(\?.*)?$/.exec(req.url)?.[1];
      const file = name && fileURLToPath(new URL(`../map/public/data/${name}`, import.meta.url));
      if (!file || !existsSync(file) || !statSync(file).isFile()) return next();
      createReadStream(file).pipe(res);
    });
  },
};

export default defineConfig({
  define: { __VERSION__: JSON.stringify(process.env.GITHUB_SHA?.slice(0, 7) ?? 'yerel') }, // geri bildirimde hangi yayının görüldüğü
  base: './', // göreli yollar: oyun sitenin herhangi bir alt klasöründe çalışabilir
  plugins: [mapData],
  resolve: { dedupe: ['three'] }, // map/ kodu da aynı Three.js'i kullansın
  server: { fs: { allow: ['..'] } },
  build: { target: 'es2022', chunkSizeWarningLimit: 6000 },
});
