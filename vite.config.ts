import { defineConfig } from 'vite'
export default defineConfig({
  server:{watch:{ignored:['**/release/**','**/proof/**','**/.qa/**','**/blender/**']}},
  build:{chunkSizeWarningLimit:800}
})
