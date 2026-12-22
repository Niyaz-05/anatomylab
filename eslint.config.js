import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/**
 * Architecture boundaries (see docs/DECISIONS.md, D-07).
 * Each layer may only import "downwards":
 *   app -> features -> stores -> domain
 *                 \-> viewer (mesh IDs only, no anatomy knowledge)
 *                 \-> design-system (no product knowledge)
 */
function boundary(layer, forbidden, message) {
  const group = forbidden.flatMap((name) =>
    name.startsWith('pkg:') ? [name.slice(4)] : [`@/${name}`, `@/${name}/**`, `**/${name}/**`],
  );
  return {
    files: [`src/${layer}/**/*.{ts,tsx}`],
    rules: { 'no-restricted-imports': ['error', { patterns: [{ group, message }] }] },
  };
}

export default tseslint.config(
  {
    ignores: [
      'dist',
      'dev-dist',
      'coverage',
      'playwright-report',
      'test-results',
      'node_modules',
      'public',
    ],
  },
  js.configs.recommended,
  tseslint.configs.recommendedTypeChecked,
  tseslint.configs.stylisticTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: { allowDefaultProject: ['eslint.config.js'] },
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/consistent-type-imports': ['error', { fixStyle: 'inline-type-imports' }],
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/consistent-type-definitions': ['error', 'interface'],
      '@typescript-eslint/no-misused-promises': [
        'error',
        { checksVoidReturn: { attributes: false } },
      ],
      eqeqeq: ['error', 'always'],
      'no-console': ['error', { allow: ['warn', 'error', 'info'] }],
    },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    extends: [
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
      jsxA11y.flatConfigs.recommended,
    ],
    languageOptions: { globals: globals.browser },
  },
  {
    files: ['scripts/**/*.ts', 'content-src/**/*.ts', 'e2e/**/*.ts', '*.config.ts'],
    languageOptions: { globals: globals.node },
    rules: { 'no-console': 'off' },
  },
  {
    files: ['**/*.js'],
    extends: [tseslint.configs.disableTypeChecked],
    languageOptions: { globals: globals.node },
  },
  boundary(
    'domain',
    [
      'features',
      'stores',
      'viewer',
      'design-system',
      'app',
      'platform',
      'pkg:react',
      'pkg:react-dom',
      'pkg:three',
      'pkg:@react-three/*',
    ],
    'The domain layer is pure TypeScript: no UI, no renderer, no stores.',
  ),
  boundary(
    'viewer',
    ['features', 'stores', 'domain', 'app', 'platform'],
    'The viewer only knows mesh IDs. Map anatomy to meshes in src/features/viewport.',
  ),
  boundary(
    'design-system',
    ['features', 'stores', 'domain', 'viewer', 'app', 'platform'],
    'Design-system components carry no product knowledge.',
  ),
  boundary(
    'stores',
    ['features', 'viewer', 'design-system', 'app', 'pkg:three', 'pkg:@react-three/*'],
    'Stores hold state and commands only; they must not depend on UI or renderer code.',
  ),
  boundary(
    'platform',
    ['features', 'stores', 'viewer', 'design-system', 'app'],
    'Platform adapters (storage, service worker) are independent of the app above them.',
  ),
  prettier,
);
