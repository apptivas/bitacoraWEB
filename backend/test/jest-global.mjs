// En modo ESM Jest no inyecta el objeto global `jest` (jest.fn, jest.spyOn...). Las pruebas lo usan como global,
// así que se publica aquí una vez para todas.
import { jest } from '@jest/globals';

globalThis.jest = jest;
