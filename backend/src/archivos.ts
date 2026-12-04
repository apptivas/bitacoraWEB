import { existsSync } from 'node:fs';
import { join } from 'node:path';

// Ruta dentro de backend/archivos (logotipo y manuales). Este archivo está en src/ (o dist/), un nivel debajo de backend/;
// en Vercel el código se empaqueta en otro lugar y la carpeta queda en el directorio de trabajo (vercel.json la incluye con
// includeFiles).
export function carpetaArchivos(...partes: string[]): string {
  const candidatas = [join(__dirname, '..', 'archivos'), join(process.cwd(), 'archivos')];
  const carpeta = candidatas.find((c) => existsSync(c)) ?? candidatas[candidatas.length - 1];
  return join(carpeta, ...partes);
}
