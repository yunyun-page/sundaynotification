import react from '@vitejs/plugin-react';
import { cloudflare } from '@cloudflare/vite-plugin';
import { defineConfig } from 'vite';
import type { Plugin } from 'vite';

function versionManifestPlugin(): Plugin {
  return {
    name: 'sunday-version-manifest',
    generateBundle(_options, bundle) {
      const entry = Object.values(bundle).find(
        (item) => item.type === 'chunk' && item.isEntry && /^assets\/index-.+\.js$/.test(item.fileName)
      );
      if (!entry) return;
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: JSON.stringify({ asset: `/${entry.fileName}` }),
      });
    },
  };
}

export default defineConfig({
  // 기본값: 모든 인터페이스 바인딩(localhost/127.0.0.1 양쪽 접속 가능).
  // 로컬 호스트 요청은 워커가 운영 데이터를 실시간 조회한다 (handler live 분기).
  server: { host: true },
  preview: { host: true },
  plugins: [react(), cloudflare({ configPath: './wrangler.jsonc' }), versionManifestPlugin()],
});
