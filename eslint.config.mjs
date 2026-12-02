import reactHooks from 'eslint-plugin-react-hooks'
import { oxogConfig } from './eslint.base.mjs'

export default [
  ...oxogConfig({ browser: true }),
  {
    // Repo policy kept from 1.x: form values are user-defined, so the public API
    // is intentionally `any`-typed.
    rules: { '@typescript-eslint/no-explicit-any': 'off' },
  },
  {
    // Follows from that policy: form values (FieldValues = Record<string, any>) flow
    // through the kernel, plugins and adapters as `any`, and the no-unsafe-* rules flag
    // every such read. They are wrong for this package's deliberately untyped values.
    files: ['src/**/*.{ts,tsx}'],
    rules: {
      '@typescript-eslint/no-unsafe-assignment': 'off',
      '@typescript-eslint/no-unsafe-member-access': 'off',
      '@typescript-eslint/no-unsafe-call': 'off',
      '@typescript-eslint/no-unsafe-argument': 'off',
      '@typescript-eslint/no-unsafe-return': 'off',
    },
  },
  {
    // The classic hooks rules (rules-of-hooks, exhaustive-deps) for the React adapter
    files: [
      'src/adapters/react/**/*.{ts,tsx}',
      'tests/unit/adapters/react/**/*.{ts,tsx}',
      'tests/unit/ssr.test.tsx',
    ],
    plugins: { 'react-hooks': reactHooks },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
    },
  },
]
