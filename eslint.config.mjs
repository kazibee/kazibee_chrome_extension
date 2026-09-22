import tseslint from 'typescript-eslint';
import globals from 'globals';
export default [
  { ignores: ['node_modules/**', 'dist/**', 'vendor/**', 'artifacts/**', '.test-build/**'] },
  ...tseslint.configs.recommended,
  { files: ['**/*.mjs'], languageOptions: { globals: { ...globals.node, ...globals.browser } },
    rules: { '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }] } },
  { files: ['src/**/*.ts'], languageOptions: { globals: { ...globals.browser, chrome: 'readonly' } },
    rules: { '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }] } },
];
