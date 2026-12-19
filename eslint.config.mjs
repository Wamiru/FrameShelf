const globals = (names) => Object.fromEntries(names.split(' ').map((name) => [name, 'readonly']));
export default [
  { ignores: ['dist/**', 'node_modules/**'] },
  {
    files: ['**/*.mjs', 'sw.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: globals('URL Blob FormData Response Buffer process console structuredClone crypto document window navigator location localStorage indexedDB setTimeout clearTimeout confirm fetch self caches AbortController')
    },
    rules: { 'no-undef': 'error', 'no-unused-vars': 'error', 'no-unreachable': 'error', 'no-empty': 'error' }
  }
];
