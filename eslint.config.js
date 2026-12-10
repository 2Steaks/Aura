import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist', 'coverage', 'node_modules', '.claude'] },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [js.configs.recommended, ...tseslint.configs.strict],
    languageOptions: { ecmaVersion: 2023, globals: globals.browser },
  },
  {
    files: ['src/app/**/*.tsx', 'src/main.tsx'],
    plugins: { 'react-hooks': reactHooks, 'react-refresh': reactRefresh },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
    },
  },
  // The audio engine must stay free of React, the DOM and every other AURA module, so it runs
  // identically live and in offline renders (architecture §2). The audio context is always
  // injected. One block per directory depth, because a relative import leaves `src/engine/`
  // with a different number of `../` segments at each depth (and blocks setting the same rule
  // replace rather than merge).
  ...[0, 1, 2, 3].map((depth) => ({
    files: [`src/engine/${'*/'.repeat(depth)}*.ts`],
    ignores: ['src/engine/**/*.test.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['react', 'react-dom', 'react/*', 'react-dom/*'],
              message: 'The engine must not depend on React.',
            },
            {
              group: [`${'../'.repeat(depth + 1)}**`],
              message: 'The engine must not import anything outside src/engine/.',
            },
          ],
        },
      ],
      'no-restricted-globals': [
        'error',
        ...['window', 'document', 'navigator', 'AudioContext', 'OfflineAudioContext'].map(
          (name) => ({
            name,
            message: 'The engine must not reach for DOM globals; inject what it needs.',
          }),
        ),
      ],
      // Every generative choice comes from the injected, seeded Random source (architecture §7).
      'no-restricted-properties': [
        'error',
        {
          object: 'Math',
          property: 'random',
          message: 'Draw from the injected RandomSource so renders stay reproducible.',
        },
      ],
    },
  })),
  {
    // Outside the engine, only its public surface may be imported (architecture §2), plus the
    // one named seam for recorded-asset manifests (architecture review, barrel narrowing).
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/engine/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/engine/*', '!**/engine/index.ts', '!**/engine/asset-manifests.ts'],
              message:
                'Import the engine through src/engine/index.ts (or asset-manifests.ts for recorded assets).',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['*.config.{js,ts}'],
    languageOptions: { globals: globals.node },
  },
);
