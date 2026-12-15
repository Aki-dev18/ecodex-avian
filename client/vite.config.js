//import react plugin and vite config helper
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

//configure vite build and dev server
export default defineConfig({
  //enable react jsx support
  plugins: [react()],
  server: {
    //forward /api requests to express backend on port 5000
    proxy: {
      '/api': {
        target: 'http://localhost:5000',
        //adjust request origin header to match backend target
        changeOrigin: true,
      },
    },
  },
})