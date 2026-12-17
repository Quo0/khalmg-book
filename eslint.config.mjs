import tseslint from 'typescript-eslint';
const limits = (...group) => [
  'error',
  {
    patterns: [
      { group, message: 'Use an abstract domain contract and wire adapters through DI providers.' },
    ],
  },
];
const external = ['firebase', 'firebase/**', 'dexie', 'ts-fsrs', 'pdfjs-dist', 'pdfjs-dist/**'];
export default [
  {
    files: ['src/**/*.ts'],
    languageOptions: { parser: tseslint.parser },
    plugins: { '@typescript-eslint': tseslint.plugin },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      'no-debugger': 'error',
    },
  },
  {
    files: ['src/app/**/infrastructure/**/*.ts'],
    rules: { 'no-restricted-imports': limits('**/ui/**', '**/application/**') },
  },
  {
    files: ['src/app/**/domain/**/*.ts'],
    rules: {
      'no-restricted-imports': limits(
        ...external,
        '@angular/**',
        '**/infrastructure/**',
        '**/application/**',
        '**/ui/**',
      ),
    },
  },
  {
    files: ['src/app/**/application/**/*.ts'],
    rules: { 'no-restricted-imports': limits(...external, '**/infrastructure/**', '**/ui/**') },
  },
  {
    files: ['src/app/**/ui/**/*.ts', 'src/app/app.ts'],
    rules: { 'no-restricted-imports': limits(...external, '**/infrastructure/**') },
  },
];
