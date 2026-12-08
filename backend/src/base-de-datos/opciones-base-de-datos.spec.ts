import { opcionesBaseDeDatos, rutaBaseLocal } from './opciones-base-de-datos.js';

describe('opcionesBaseDeDatos', () => {
  it('sin TURSO_DATABASE_URL usa el archivo SQLite local y sincroniza', () => {
    const o = opcionesBaseDeDatos({});
    expect(o).toMatchObject({ type: 'better-sqlite3', database: rutaBaseLocal(), synchronize: true });
    expect('driver' in o).toBe(false);
  });

  it('con TURSO_DATABASE_URL usa el conector de Turso', () => {
    const o = opcionesBaseDeDatos({
      TURSO_DATABASE_URL: ' libsql://bitacora-prueba.turso.io ',
      TURSO_AUTH_TOKEN: 'token',
    });
    expect(o).toMatchObject({ type: 'better-sqlite3', database: ':memory:' });
    expect(typeof (o as { driver?: unknown }).driver).toBe('function');
  });

  it('DB_SINCRONIZAR=false desactiva la sincronización del esquema', () => {
    expect(opcionesBaseDeDatos({ DB_SINCRONIZAR: 'false' }).synchronize).toBe(false);
    expect(opcionesBaseDeDatos({ DB_SINCRONIZAR: 'true' }).synchronize).toBe(true);
  });
});
