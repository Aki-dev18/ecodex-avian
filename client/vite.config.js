//import react plugin and vite config helper
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

//configure vite build and dev server
export default defineConfig({
  //enable react jsx support
  plugins: [react()],
  server: {
    allowedHosts: true,
    //forward /api and /uploads requests to express backend on port 5000
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:5000',
        //adjust request origin header to match backend target
        changeOrigin: true,
      },
      '/uploads': {
        target: 'http://127.0.0.1:5000',
        //forward uploaded bird images from express static folder
        changeOrigin: true,
      },
    },
  },
})