import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
// Las llamadas a /auth se reenvían al backend NestJS (puerto 3000) para evitar CORS en desarrollo.
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/auth': 'http://localhost:3000',
    },
  },
})
