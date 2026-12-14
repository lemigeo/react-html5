import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [react()],
    server: {
      // IAM이 CORS를 열지 않으므로 개발 중에는 같은 출처로 프록시한다.
      proxy: { '/api': { target: env.IAM_URL || 'http://localhost:8080', changeOrigin: true } },
    },
  };
});
