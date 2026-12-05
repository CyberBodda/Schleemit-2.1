import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Component tests: Vitest runs them in jsdom, a fake browser made of plain JavaScript
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'], // the server has its own tests, run from server/
    css: false, // the tests check behaviour, not how things look
  },
  server: {
    // The browser asks Vite for /api/..., and Vite passes it on to our Express
    // server. To the browser it all comes from one place, so there is no CORS.
    proxy: {
      '/api': process.env.API_URL ?? 'http://localhost:3000',
    },
  },
})
