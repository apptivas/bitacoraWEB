import { Injectable, ServiceUnavailableException } from '@nestjs/common';

// Verifica en Cloudflare que el token del widget Turnstile fue generado por una persona. Se usa al crear cuenta y al
// iniciar sesión. Si la verificación no está configurada o no se puede completar, se rechaza (falla cerrada): es mejor
// no dejar entrar que dejar pasar a un bot.
const URL_VERIFICACION = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

@Injectable()
export class TurnstileService {
  async verificar(token: string, ip?: string): Promise<boolean> {
    const secreto = process.env.TURNSTILE_SECRET_KEY;
    if (!secreto) {
      throw new ServiceUnavailableException(
        'La verificación de seguridad no está configurada en el servidor.',
      );
    }

    const cuerpo = new URLSearchParams({ secret: secreto, response: token });
    if (ip) cuerpo.set('remoteip', ip);

    let respuesta: Response;
    try {
      respuesta = await fetch(URL_VERIFICACION, { method: 'POST', body: cuerpo });
    } catch (error) {
      console.error('No se pudo contactar a Turnstile:', error);
      throw new ServiceUnavailableException(
        'No se pudo completar la verificación de seguridad. Inténtalo de nuevo.',
      );
    }

    if (!respuesta.ok) return false;
    const datos = (await respuesta.json()) as { success?: boolean };
    return datos.success === true;
  }
}
