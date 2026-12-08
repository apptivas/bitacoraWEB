import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { correosDePrueba } from './mock-correo.js';
import { TOKEN_TURNSTILE_PRUEBA } from './mock-turnstile.js';

// Crear una cuenta tiene dos pasos: se pide un código de verificación al correo y luego se confirma con el código y la
// contraseña. Estas funciones lo hacen en las pruebas leyendo el código del correo simulado.

// Paso 1: pide el código de verificación. Devuelve la petición para comprobar su respuesta (200, 400, 409...).
export function solicitarRegistroDePrueba(app: INestApplication<App>, correo: string) {
  return request(app.getHttpServer()).post('/auth/registro').send({ correo, turnstileToken: TOKEN_TURNSTILE_PRUEBA });
}

// El último código de verificación enviado a ese correo. Se lee de la lista compartida de correos simulados, o de la
// que se indique (algunas pruebas llevan su propia lista).
export function codigoDeVerificacionEnviadoA(
  correo: string,
  lista: { destinatario: string; asunto: string; mensaje: string }[] = correosDePrueba,
): string {
  const destino = correo.trim().toLowerCase();
  const enviados = lista.filter((c) => c.destinatario === destino && c.asunto.includes('Verifica tu correo'));
  const coincidencia = /Tu código de verificación es: (\d{6})/.exec(enviados.at(-1)?.mensaje ?? '');
  if (!coincidencia) throw new Error(`No se envió un código de verificación a ${correo}`);
  return coincidencia[1];
}

// Paso 2: confirma con el código y la contraseña. Devuelve la petición para comprobar su respuesta.
export function confirmarRegistroDePrueba(app: INestApplication<App>, correo: string, codigo: string, clave: string) {
  return request(app.getHttpServer()).post('/auth/registro/confirmar').send({ correo, codigo, clave });
}

// Crea y habilita una cuenta completa (los dos pasos). Devuelve la respuesta con la sesión (token y usuario).
export async function registrarCuentaDePrueba(
  app: INestApplication<App>,
  correo: string,
  clave: string,
  lista: { destinatario: string; asunto: string; mensaje: string }[] = correosDePrueba,
) {
  await solicitarRegistroDePrueba(app, correo).expect(200);
  return confirmarRegistroDePrueba(app, correo, codigoDeVerificacionEnviadoA(correo, lista), clave).expect(201);
}
