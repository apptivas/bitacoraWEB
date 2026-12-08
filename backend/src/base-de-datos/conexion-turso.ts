import Libsql from 'libsql';

// Conexión a Turso con la forma que TypeORM espera de better-sqlite3 (solo usa `prepare`, `pragma` y `close`).
//
// Turso atiende cada conexión remota en un "stream" que cierra tras unos segundos sin uso, y `libsql` no lo reabre solo:
// la siguiente consulta falla con `stream not found`. Por eso esta clase:
//   1. abre una conexión nueva antes de usarla si estuvo inactiva más de `INACTIVIDAD_MAXIMA_MS`, y
//   2. si aun así el stream expiró, reabre y repite la operación una vez.
// Dentro de una transacción no se repite nada: la transacción vivía en el stream perdido, así que se reabre la conexión
// para lo que venga después y se informa el error.

type BaseLibsql = InstanceType<typeof Libsql>;
// Lo que se usa de una sentencia de libsql (sus tipos genéricos no aceptan parámetros `unknown[]`).
interface SentenciaLibsql {
  readonly reader: boolean;
  run(...parametros: unknown[]): unknown;
  all(...parametros: unknown[]): unknown[];
  get(...parametros: unknown[]): unknown;
}

export const INACTIVIDAD_MAXIMA_MS = 5_000;

export function esStreamExpirado(error: unknown): boolean {
  const mensaje = error instanceof Error ? error.message : String(error);
  return /stream (not found|expired)|STREAM_EXPIRED/i.test(mensaje);
}

// Funciones que abren la conexión real y dan la hora; se inyectan para poder probar la clase sin red.
export interface DependenciasConexion {
  abrir: () => BaseLibsql;
  ahora?: () => number;
}

export class ConexionTurso {
  private db: BaseLibsql;
  // Cambia cada vez que se reabre; las sentencias preparadas con otra generación se vuelven a preparar.
  private generacion = 0;
  private ultimoUso: number;
  private enTransaccion = false;
  private readonly abrir: () => BaseLibsql;
  private readonly ahora: () => number;

  constructor(dependencias: DependenciasConexion) {
    this.abrir = dependencias.abrir;
    this.ahora = dependencias.ahora ?? Date.now;
    this.db = this.abrir();
    this.ultimoUso = this.ahora();
  }

  prepare(sql: string): SentenciaTurso {
    return this.usar(() => new SentenciaTurso(this, sql, this.prepararEnConexionActual(sql), this.generacion));
  }

  pragma(fuente: string, opciones?: { simple?: boolean }): unknown {
    return this.usar(() => this.db.pragma(fuente, opciones));
  }

  exec(sql: string): this {
    this.usar(() => this.db.exec(sql));
    return this;
  }

  close(): void {
    try {
      this.db.close();
    } catch {
      // ya estaba cerrada o el stream había expirado
    }
  }

  // Ejecuta `operacion` sobre la conexión vigente, con la reapertura y el reintento descritos arriba.
  usar<T>(operacion: () => T): T {
    if (!this.enTransaccion && this.ahora() - this.ultimoUso > INACTIVIDAD_MAXIMA_MS) this.reabrir();
    try {
      return operacion();
    } catch (error) {
      if (!esStreamExpirado(error)) throw error;
      const estabaEnTransaccion = this.enTransaccion;
      this.reabrir();
      if (estabaEnTransaccion) throw error;
      return operacion();
    } finally {
      this.ultimoUso = this.ahora();
    }
  }

  // Lleva la cuenta de si hay una transacción abierta, según las sentencias que TypeORM ejecuta.
  registrarSentencia(sql: string): void {
    if (/^\s*BEGIN\b/i.test(sql)) this.enTransaccion = true;
    else if (/^\s*(COMMIT|END)\b/i.test(sql) || /^\s*ROLLBACK\s*(TRANSACTION)?\s*;?\s*$/i.test(sql)) {
      this.enTransaccion = false;
    }
  }

  generacionActual(): number {
    return this.generacion;
  }

  prepararEnConexionActual(sql: string): SentenciaLibsql {
    return this.db.prepare(sql) as unknown as SentenciaLibsql;
  }

  private reabrir(): void {
    this.close();
    this.db = this.abrir();
    this.generacion++;
    this.enTransaccion = false;
  }
}

// Sentencia preparada. TypeORM guarda las sentencias en caché, así que si la conexión se reabrió desde que se preparó,
// se vuelve a preparar sobre la conexión nueva antes de ejecutarla.
export class SentenciaTurso {
  constructor(
    private readonly conexion: ConexionTurso,
    private readonly sql: string,
    private sentencia: SentenciaLibsql,
    private generacion: number,
  ) {}

  get reader(): boolean {
    return this.sentencia.reader;
  }

  run(...parametros: unknown[]) {
    const resultado = this.ejecutar((s) => s.run(...parametros));
    this.conexion.registrarSentencia(this.sql);
    return resultado;
  }

  all(...parametros: unknown[]): unknown[] {
    return this.ejecutar((s) => s.all(...parametros));
  }

  get(...parametros: unknown[]): unknown {
    return this.ejecutar((s) => s.get(...parametros));
  }

  private ejecutar<T>(operacion: (s: SentenciaLibsql) => T): T {
    return this.conexion.usar(() => {
      const generacion = this.conexion.generacionActual();
      if (generacion !== this.generacion) {
        this.sentencia = this.conexion.prepararEnConexionActual(this.sql);
        this.generacion = generacion;
      }
      return operacion(this.sentencia);
    });
  }
}
