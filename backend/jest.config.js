/** @type {import('jest').Config} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  // El primer arranque de ts-jest compila todo; evita falsos timeouts en CI.
  testTimeout: 20000,
  roots: ['<rootDir>/tests'],
  moduleNameMapper: {
    '^@alfa/shared$': '<rootDir>/../shared/src/index.ts',
  },
  setupFiles: ['<rootDir>/tests/setup-env.ts'],
  collectCoverageFrom: [
    'src/**/*.ts',
    '!src/server.ts',
    '!src/worker.ts',
    '!src/shared/db/pool.ts',
  ],
  // RNF-11: 60% general. Los módulos de cálculo y validación (CU-01 y CU-03)
  // subirán su umbral a 90% cuando se implementen (ver docs/guia-de-desarrollo.md).
  coverageThreshold: {
    global: { branches: 60, functions: 60, lines: 60, statements: 60 },
  },
};
