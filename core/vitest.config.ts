import { defineConfig } from 'vitest/config'

// Whole simulations run inside these tests; give them room on a busy machine.
export default defineConfig({ test: { testTimeout: 30_000 } })
