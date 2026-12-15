import base from './base.js'
import react from 'eslint-plugin-react'
import reactHooks from 'eslint-plugin-react-hooks'

export default [
  ...base,
  {
    files: ['**/*.{ts,tsx,jsx}'],
    plugins: {
      react,
      'react-hooks': reactHooks,
    },
    settings: {
      react: { version: 'detect' },
    },
    rules: {
      ...react.configs.recommended.rules,
      // eslint-plugin-react-hooks 7's `recommended` also turns on the React
      // Compiler rules (set-state-in-effect, refs, ...), which flag existing
      // components. Keep the two rules 5.x's `recommended` had; adopting the
      // compiler rules is a separate change that needs those components fixed.
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      'react/react-in-jsx-scope': 'off',
      'react/prop-types': 'off',
    },
  },
  // Expo's babel/metro config files are CommonJS — opt them out of the ESM
  // defaults so `require`, `module`, and `__dirname` aren't flagged.
  {
    files: ['babel.config.js', 'metro.config.js', '**/*.config.cjs'],
    languageOptions: {
      sourceType: 'commonjs',
      globals: {
        require: 'readonly',
        module: 'readonly',
        __dirname: 'readonly',
        process: 'readonly',
      },
    },
    rules: {
      '@typescript-eslint/no-require-imports': 'off',
    },
  },
]
