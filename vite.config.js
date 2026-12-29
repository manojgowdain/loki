import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import basicSsl from '@vitejs/plugin-basic-ssl'

// https://vite.dev/config/
// HTTPS is enabled so the browser Geolocation API (GPS) works when the
// dev server is opened from a phone on the LAN (GPS needs a secure context).
export default defineConfig({
  plugins: [react(), basicSsl()],
  server: {
    host: true,
  },
})
