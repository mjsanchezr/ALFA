// Configuración única de ESLint para todo el monorepo (shared, backend y frontend).
import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: ['**/node_modules/**', '**/dist/**', '**/coverage/**', 'datos-generados/**'],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrors: 'none' },
      ],
      '@typescript-eslint/consistent-type-imports': ['error', { fixStyle: 'inline-type-imports' }],
      eqeqeq: ['error', 'always'],
      'no-console': 'off',
    },
  },
  {
    files: ['backend/**/*.ts', 'shared/**/*.ts', 'tests/**/*.js', '**/*.config.js'],
    languageOptions: { globals: { ...globals.node } },
  },
  {
    files: ['backend/jest.config.js'],
    rules: { '@typescript-eslint/no-require-imports': 'off' },
    languageOptions: { sourceType: 'commonjs' },
  },
  {
    // Límites entre módulos (sección 11.3): un módulo solo usa los contratos
    // de otro a través de su index.ts, nunca sus archivos internos.
    files: ['backend/src/modules/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: String.raw`^(\.\./)+(solicitudes|empresas|empleados|notificaciones)/(?!index$|contrato$)`,
              message:
                'Importa otro módulo solo desde su index.ts o contrato.ts. Si necesitas algo que no expone, pídelo por PR a su responsable.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['tests/carga/**/*.js'],
    languageOptions: { globals: { __ENV: 'readonly', __VU: 'readonly' } },
  },
  {
    files: ['frontend/**/*.{ts,tsx}'],
    languageOptions: { globals: { ...globals.browser } },
    plugins: { 'react-hooks': reactHooks },
    rules: reactHooks.configs.recommended.rules,
  },
  prettier,
);
