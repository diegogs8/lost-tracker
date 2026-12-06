import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// base './' permite desplegar en GitHub Pages (subcarpeta) o en la raíz de Netlify/Vercel/Cloudflare
export default defineConfig({
  plugins: [react()],
  base: './',
})
