import path from 'node:path'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const frontendDirectory = path.dirname(fileURLToPath(import.meta.url))

export default defineConfig(() => {
  return {
    root: frontendDirectory,
    plugins: [react()],
    server: {
      proxy: {
        '/auth': 'http://localhost:9000',
        '/conversations': 'http://localhost:9000',
        '/pdfs': 'http://localhost:9000',
        '/user-query': 'http://localhost:9000',
        '/upload-pdf': 'http://localhost:9000',
        '/agent': 'http://localhost:9000',
        '/command': 'http://localhost:9000'
      }
    },
    build: {
      outDir: path.resolve(frontendDirectory, 'dist'),
      emptyOutDir: true
    }
  }
})
