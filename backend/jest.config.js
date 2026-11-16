/** @type {import('jest').Config} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  // El primer arranque de ts-jest compila todo; evita falsos timeouts en CI.
  testTimeout: 20000,
  // Las pruebas de cada módulo viven en su carpeta pruebas/; las de toda la aplicación, en tests/.
  roots: ['<rootDir>/src', '<rootDir>/tests'],
  moduleNameMapper: {
    '^@alfa/shared$': '<rootDir>/../shared/src/index.ts',
  },
  setupFiles: ['<rootDir>/tests/setup-env.ts'],
  collectCoverageFrom: [
    'src/**/*.ts',
    '!src/server.ts',
    '!src/worker.ts',
    '!src/shared/db/pool.ts',
    '!src/**/pruebas/**',
  ],
  // RNF-11: 60% general. El módulo de cálculo de garantía y saldo (CU-03) exige 90%;
  // el de validación de CU-01 subirá su umbral cuando se implemente
  // (ver docs/guia-de-desarrollo.md).
  coverageThreshold: {
    global: { branches: 60, functions: 60, lines: 60, statements: 60 },
    './src/modules/empleados/dominio/calculo.ts': {
      branches: 90,
      functions: 90,
      lines: 90,
      statements: 90,
    },
  },
};
