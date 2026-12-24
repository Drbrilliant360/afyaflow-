import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  // Built into the repository root, where the server looks for it.
  build: { outDir: '../dist', emptyOutDir: true },
  // `fs.allow`: the dev server may read ../shared (the Ask safety rules the API also uses).
  server: { proxy: { '/api': 'http://localhost:8787' }, fs: { allow: ['..'] } },
})
