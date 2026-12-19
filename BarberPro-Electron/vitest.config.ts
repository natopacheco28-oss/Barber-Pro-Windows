import { defineConfig } from 'vitest/config'
import { resolve } from 'node:path'

export default defineConfig({
  resolve: {
    alias: {
      '@shared': resolve(__dirname, 'src/shared')
    }
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'verify/**/*.test.ts'],
    globals: false,
    testTimeout: 60_000,
    hookTimeout: 60_000
  }
})