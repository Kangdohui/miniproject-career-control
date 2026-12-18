import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { chatgptPlanPlugin } from './chatgptPlanPlugin.js'
import { providerAuthPlugin } from './providerAuthPlugin.js'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    plugins: [react(), providerAuthPlugin({
      googleClientId: env.GOOGLE_CLIENT_ID,
      googleClientSecret: env.GOOGLE_CLIENT_SECRET,
      kakaoRestApiKey: env.KAKAO_REST_API_KEY,
      kakaoClientSecret: env.KAKAO_CLIENT_SECRET,
    }), chatgptPlanPlugin()],
    server: { host: '127.0.0.1', port: 5180, strictPort: true },
  }
})
