import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [react()],
    server: {
      // IAM이 CORS를 열지 않으므로 개발 중에는 같은 출처로 프록시한다.
      proxy: {
        '/api': { target: env.IAM_URL || 'http://localhost:8080', changeOrigin: true },
        // go-socket 게이트웨이(-ws-listen)의 WebSocket. Host 를 바꾸지 않아야 게이트웨이의 출처 검사(같은 호스트만 허용)를 통과한다.
        '/ws': { target: env.GATEWAY_URL || 'http://localhost:7001', ws: true },
      },
    },
  };
});
