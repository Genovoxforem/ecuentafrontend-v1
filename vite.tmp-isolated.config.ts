import { defineConfig, mergeConfig } from 'vite'
import base from './vite.config'
export default defineConfig((env) => mergeConfig(typeof base === 'function' ? (base as any)(env) : base, { cacheDir: 'C:/Users/Ashika T S/AppData/Local/Temp/claude/4b6cc918dd1407f2/b4ed1a7b-a3cc-4a22-8edf-da35d46f76f4/scratchpad/vite-cache', server: { port: 5177, strictPort: true } }))
