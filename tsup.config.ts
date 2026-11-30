import { defineConfig } from 'tsup'

export default defineConfig({
  entry: {
    index: 'src/index.ts',
    'plugins/index': 'src/plugins/index.ts',
    'react/index': 'src/adapters/react/index.ts',
    'vue/index': 'src/adapters/vue/index.ts',
    'svelte/index': 'src/adapters/svelte/index.ts',
  },

  format: ['esm', 'cjs'],
  dts: true,
  clean: true,
  minify: true,
  treeshake: true,
  // Shared code (kernel, core plugins, utils) lives in shared chunks instead
  // of being copied into every entry
  splitting: true,
  sourcemap: true,

  external: [
    'react',
    'react-dom',
    'vue',
    'svelte',
  ],
})
