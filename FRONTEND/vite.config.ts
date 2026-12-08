import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
// Las rutas de la API (/auth, /elementos) se reenvían al backend NestJS (puerto 3000) para evitar CORS en desarrollo.
// Al agregar una ruta nueva al backend, agréguela aquí y en vercel.json (que hace lo mismo en producción).
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/auth': 'http://localhost:3000',
      '/admin': 'http://localhost:3000',
      '/catalogo': 'http://localhost:3000',
      '/contacto': 'http://localhost:3000',
      '/gbd': 'http://localhost:3000',
      '/mapa': 'http://localhost:3000',
      '/solicitudes': 'http://localhost:3000',
      '/manuales': 'http://localhost:3000',
    },
  },
})
