// El backend es ESM ("type": "module" en package.json), así que Jest corre en modo ESM
// (`--experimental-vm-modules` en los scripts de npm) y ts-jest emite módulos ES.
/** @type {import('jest').Config} */
const config = {
  moduleFileExtensions: ['js', 'json', 'ts'],
  rootDir: '.',
  testRegex: '.*\\.spec\\.ts$',
  extensionsToTreatAsEsm: ['.ts'],
  transform: {
    '^.+\\.ts$': ['ts-jest', { useESM: true }],
  },
  // Las importaciones relativas llevan `.js` (exigido por ESM); Jest debe buscar el `.ts`.
  moduleNameMapper: { '^(\\.{1,2}/.*)\\.js$': '$1' },
  // En modo ESM Jest no define el objeto global `jest`; este archivo lo deja disponible como antes.
  setupFiles: ['<rootDir>/test/jest-global.mjs'],
  collectCoverageFrom: ['src/**/*.(t|j)s'],
  coverageDirectory: './coverage',
  testEnvironment: 'node',
};

export default config;
