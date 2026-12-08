import { ConexionTurso, INACTIVIDAD_MAXIMA_MS, esStreamExpirado } from './conexion-turso.js';

const ERROR_STREAM = new Error('Hrana(Api("status=404 Not Found, body={\\"error\\":\\"stream not found: b64:ace\\"}"))');

// Conexión libsql simulada: cuenta lo que se ejecuta y puede fallar como un stream expirado.
function conexionSimulada(nombre: string, registro: string[], fallos: { pendientes: number }) {
  const fallar = () => {
    if (fallos.pendientes > 0) {
      fallos.pendientes--;
      throw ERROR_STREAM;
    }
  };
  return {
    prepare: (sql: string) => {
      fallar();
      return {
        reader: sql.startsWith('SELECT'),
        all: () => {
          fallar();
          registro.push(`${nombre}:all:${sql}`);
          return [{ conexion: nombre }];
        },
        get: () => ({ conexion: nombre }),
        run: () => {
          fallar();
          registro.push(`${nombre}:run:${sql}`);
          return { changes: 1, lastInsertRowid: 1 };
        },
      };
    },
    pragma: () => [],
    exec: () => undefined,
    close: () => registro.push(`${nombre}:close`),
  };
}

function crear() {
  const registro: string[] = [];
  const fallos = { pendientes: 0 };
  let abiertas = 0;
  let reloj = 0;
  const conexion = new ConexionTurso({
    abrir: () => conexionSimulada(`c${++abiertas}`, registro, fallos) as never,
    ahora: () => reloj,
  });
  return {
    conexion,
    registro,
    fallos,
    abiertas: () => abiertas,
    avanzar: (ms: number) => (reloj += ms),
  };
}

describe('ConexionTurso', () => {
  it('reconoce el error de stream expirado', () => {
    expect(esStreamExpirado(ERROR_STREAM)).toBe(true);
    expect(esStreamExpirado(new Error('SQLITE_CONSTRAINT: UNIQUE'))).toBe(false);
  });

  it('si el stream expiró, reabre la conexión y repite la consulta una vez', () => {
    const p = crear();
    p.fallos.pendientes = 1;
    expect(p.conexion.prepare('SELECT 1').all()).toEqual([{ conexion: 'c2' }]);
    expect(p.abiertas()).toBe(2);
  });

  it('abre una conexión nueva antes de usarla tras un rato inactiva', () => {
    const p = crear();
    p.conexion.prepare('SELECT 1').all();
    p.avanzar(INACTIVIDAD_MAXIMA_MS + 1);
    expect(p.conexion.prepare('SELECT 2').all()).toEqual([{ conexion: 'c2' }]);
    expect(p.registro).toContain('c1:close');
  });

  it('una sentencia en caché se vuelve a preparar sobre la conexión nueva', () => {
    const p = crear();
    const sentencia = p.conexion.prepare('SELECT 1');
    p.avanzar(INACTIVIDAD_MAXIMA_MS + 1);
    expect(sentencia.all()).toEqual([{ conexion: 'c2' }]);
  });

  it('dentro de una transacción no repite: reabre para después y devuelve el error', () => {
    const p = crear();
    p.conexion.prepare('BEGIN TRANSACTION').run();
    p.avanzar(INACTIVIDAD_MAXIMA_MS + 1); // en transacción no se reabre por inactividad
    const insertar = p.conexion.prepare('INSERT INTO t VALUES (1)');
    p.fallos.pendientes = 1;
    expect(() => insertar.run()).toThrow(ERROR_STREAM);
    expect(p.abiertas()).toBe(2);
    expect(p.registro.filter((r) => r.includes('INSERT'))).toEqual([]);
    // la conexión nueva ya no está en transacción: la siguiente consulta funciona
    expect(p.conexion.prepare('SELECT 1').all()).toEqual([{ conexion: 'c2' }]);
  });

  it('al terminar la transacción vuelve a reintentar', () => {
    const p = crear();
    p.conexion.prepare('BEGIN TRANSACTION').run();
    p.conexion.prepare('COMMIT').run();
    p.fallos.pendientes = 1;
    expect(p.conexion.prepare('SELECT 1').all()).toEqual([{ conexion: 'c2' }]);
  });

  it('ROLLBACK TO SAVEPOINT no cierra la transacción', () => {
    const p = crear();
    p.conexion.prepare('BEGIN TRANSACTION').run();
    p.conexion.prepare('ROLLBACK TO SAVEPOINT typeorm_1').run();
    p.fallos.pendientes = 1;
    expect(() => p.conexion.prepare('SELECT 1').all()).toThrow(ERROR_STREAM);
  });

  it('los demás errores se devuelven sin reintentar', () => {
    const p = crear();
    const otro = new Error('SQLITE_CONSTRAINT: UNIQUE');
    expect(() =>
      p.conexion.usar(() => {
        throw otro;
      }),
    ).toThrow(otro);
    expect(p.abiertas()).toBe(1);
  });
});
