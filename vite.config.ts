import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const api = 'http://127.0.0.1:8700';

export default defineConfig({
  plugins: [react()],
  server: { port: 5199, proxy: { '/api': api, '/health': api, '/admin': api } },
});
