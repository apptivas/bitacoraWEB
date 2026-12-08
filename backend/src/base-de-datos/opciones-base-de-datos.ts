import type { TypeOrmModuleOptions } from '@nestjs/typeorm';
import Libsql from 'libsql';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { ConexionTurso } from './conexion-turso.js';

// Variables de entorno que deciden a qué base se conecta el backend.
export interface VariablesBaseDeDatos {
  // URL de la base en Turso (libsql://<base>-<organizacion>.turso.io). Si existe, se usa Turso en lugar del archivo local.
  TURSO_DATABASE_URL?: string;
  // Token de acceso de Turso (`turso db tokens create <base>`).
  TURSO_AUTH_TOKEN?: string;
  // 'false' desactiva la sincronización automática del esquema al arrancar (recomendado en Vercel una vez creadas las tablas).
  DB_SINCRONIZAR?: string;
}

// Ruta del archivo SQLite local. Depende del directorio de trabajo, por eso el backend se arranca desde backend/.
export function rutaBaseLocal(): string {
  return resolve(process.cwd(), '..', 'SLQLITE', 'data', 'bitacora.sqlite');
}

// Vercel arma la función siguiendo los `require` escritos en el código, pero `libsql` carga su binario con uno dinámico
// (`@libsql/${plataforma}`) que no ve. Nombrar aquí el binario de Vercel (Linux x64, glibc) hace que lo incluya.
function cargarBinarioDeVercel(): void {
  if (process.platform !== 'linux' || process.arch !== 'x64') return;
  try {
    createRequire(import.meta.url)('@libsql/linux-x64-gnu');
  } catch {
    // Otro Linux (por ejemplo musl): libsql elegirá su binario por su cuenta.
  }
}

// TypeORM no tiene un driver propio para Turso, pero `libsql` (el cliente de Turso) tiene la misma API que better-sqlite3.
// TypeORM acepta ese módulo en la opción `driver` y lo construye con `new driver(database, opciones)`; esta clase ignora
// esos argumentos y abre siempre la base remota con su token, envuelta en `ConexionTurso` (reconexión automática).
export function conectorTurso(url: string, authToken: string | undefined): new () => object {
  cargarBinarioDeVercel();
  return class extends ConexionTurso {
    constructor() {
      super({
        // Los tipos de `libsql` vienen de better-sqlite3 y no declaran `authToken`, aunque la librería lo usa.
        abrir: () => new Libsql(url, { authToken: authToken ?? '' } as ConstructorParameters<typeof Libsql>[1]),
      });
    }
  };
}

// Opciones de TypeORM: Turso si está TURSO_DATABASE_URL; si no, el archivo SQLite local de siempre.
export function opcionesBaseDeDatos(
  variables: VariablesBaseDeDatos = process.env,
): TypeOrmModuleOptions {
  const comunes = {
    autoLoadEntities: true,
    synchronize: variables.DB_SINCRONIZAR?.trim().toLowerCase() !== 'false',
  };
  const url = variables.TURSO_DATABASE_URL?.trim();

  if (!url) {
    return { type: 'better-sqlite3', database: rutaBaseLocal(), ...comunes };
  }

  return {
    type: 'better-sqlite3',
    // Solo es una etiqueta: la conexión real la abre `conectorTurso`. Con ':memory:' TypeORM no intenta crear una carpeta
    // para la base (en Vercel el disco es de solo lectura).
    database: ':memory:',
    driver: conectorTurso(url, variables.TURSO_AUTH_TOKEN?.trim()),
    ...comunes,
  };
}
