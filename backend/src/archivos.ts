import { existsSync } from 'node:fs';
import { join } from 'node:path';

// Ruta dentro de backend/archivos (logotipo y manuales). Este archivo está en src/ (o dist/), un nivel debajo de backend/.
// Vercel incluye la carpeta en la función porque ve la ruta fija `join(import.meta.dirname, '..', 'archivos')`; la segunda
// candidata cubre el caso en que el código quede en otro lugar y la carpeta en el directorio de trabajo.
export function carpetaArchivos(...partes: string[]): string {
  const candidatas = [join(import.meta.dirname, '..', 'archivos'), join(process.cwd(), 'archivos')];
  const carpeta = candidatas.find((c) => existsSync(c)) ?? candidatas[candidatas.length - 1];
  return join(carpeta, ...partes);
}
