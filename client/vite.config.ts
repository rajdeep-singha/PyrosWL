import { defineConfig } from 'vite'
import { fileURLToPath, URL } from 'node:url'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { docs } from './docs/build.ts'
import { updateFeed } from './src/release.ts'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    docs(),
    {
      name: 'latest.json',
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'latest.json', source: JSON.stringify(updateFeed) + '\n' })
      },
    },
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
})
