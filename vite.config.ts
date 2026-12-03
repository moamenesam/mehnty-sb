import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: '/mehnty-sb/',
  plugins: [react()],
});
