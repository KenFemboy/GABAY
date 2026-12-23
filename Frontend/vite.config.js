import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    babel({ presets: [reactCompilerPreset()] })
  ],
  // `npm run dev` listens on the network too: phones and laptops on the same Wi-Fi open the
  // "Network" address Vite prints. Anyone on that Wi-Fi can reach the sign-in page while it runs.
  // API calls go to /api on this same address and are passed to the API on this computer
  // (127.0.0.1, not localhost: Node may pick IPv6 ::1, and uvicorn listens on IPv4 only).
  server: {
    host: true,
    proxy: { '/api': 'http://127.0.0.1:8000' },
  },
  // Component tests (Stage 15): npm test
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.js'],
    include: ['src/**/*.test.{js,jsx}'],
    restoreMocks: true,
  },
})
