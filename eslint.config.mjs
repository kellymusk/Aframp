import nextPlugin from '@next/eslint-plugin-next'
import jsxA11y from 'eslint-plugin-jsx-a11y'
import reactHooks from 'eslint-plugin-react-hooks'
import prettierConfig from 'eslint-config-prettier'
import tseslint from 'typescript-eslint'

// `eslint-config-next`'s package only ships a legacy eslintrc-format config,
// which unconditionally loads @rushstack/eslint-patch on require and breaks
// under current ESLint — see https://github.com/microsoft/rushstack/issues.
// Going straight to the underlying plugin's own flat-config export sidesteps
// that patch entirely.
const config = [
  {
    // Public assets are runtime files, not hand-written source;
    // coverage/ is the Jest coverage report.
    ignores: [
      '.next/**',
      'node_modules/**',
      'out/**',
      'build/**',
      'coverage/**',
      'public/**',
      '.claude/**',
      '*.d.ts',
    ],
  },
  nextPlugin.configs['core-web-vitals'],
  jsxA11y.flatConfigs.recommended,
  ...tseslint.configs.recommended,
  {
    // Only the two classic hook rules: rules-of-hooks catches conditional /
    // looped hook calls, exhaustive-deps catches missing effect/memo/callback
    // dependencies. (v7's `recommended` preset also turns on the React
    // Compiler rules, which this codebase hasn't adopted.)
    plugins: { 'react-hooks': reactHooks },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
    },
  },
  {
    rules: {
      'no-console': ['error', { allow: ['warn', 'error'] }],
      'no-debugger': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      '@typescript-eslint/no-explicit-any': ['warn', { ignoreRestArgs: true }],
      '@typescript-eslint/explicit-function-return-type': 'off',
      'require-await': 'error',
      'no-return-await': 'error',
    },
  },
  {
    files: ['*.config.js', '*.config.ts', 'jest.config.js'],
    rules: {
      '@typescript-eslint/no-require-imports': 'off',
    },
  },
  {
    // CLI scripts: console output is the interface, and they run directly
    // via `node`, so CommonJS require() is the point rather than a mistake.
    files: ['scripts/**/*.js', 'scripts/**/*.mjs'],
    rules: {
      'no-console': 'off',
      '@typescript-eslint/no-require-imports': 'off',
    },
  },
  prettierConfig,
]

export default config
