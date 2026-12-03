import { HttpException, HttpStatus, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { MailService } from '../mail/mail.service';
import { enlaceGbd } from '../mail/plantillas-correo';

// Enlace para descargar la GBD (archivo compartido en Google Drive). Se puede cambiar con GBD_ENLACE en backend/.env.
export const ENLACE_GBD_POR_DEFECTO =
  'https://drive.google.com/file/d/1bITCmcDpRCCwZNiUgyAbBSvVNp08zWoH/view?usp=sharing';

// Tiempo mínimo entre dos envíos al mismo usuario, para no llenar su correo.
export const ESPERA_ENTRE_ENVIOS_SEGUNDOS = 60;

export function enlaceDeLaGbd(): string {
  const configurado = process.env.GBD_ENLACE?.trim();
  return configurado ? configurado : ENLACE_GBD_POR_DEFECTO;
}

@Injectable()
export class GbdService {
  // Cuándo se envió el último enlace a cada correo.
  private readonly ultimoEnvio = new Map<string, number>();

  constructor(private readonly mail: MailService) {}

  // Envía el enlace de la GBD al correo de la cuenta que lo pide.
  async enviarEnlace(correo: string): Promise<{ mensaje: string }> {
    const ahora = Date.now();
    const anterior = this.ultimoEnvio.get(correo) ?? 0;
    if (ahora - anterior < ESPERA_ENTRE_ENVIOS_SEGUNDOS * 1000) {
      throw new HttpException(
        'Ya te enviamos el enlace hace un momento. Revisa tu correo (también la carpeta de spam) y vuelve a intentarlo en un minuto.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    // Se marca antes de enviar, para que dos clics seguidos no manden dos correos.
    this.ultimoEnvio.set(correo, ahora);
    const plantilla = enlaceGbd(correo, enlaceDeLaGbd());
    try {
      await this.mail.enviarCorreo(correo, plantilla.asunto, plantilla.mensaje);
    } catch (error) {
      // Sin el correo no hubo envío: se permite intentarlo de nuevo enseguida.
      this.ultimoEnvio.delete(correo);
      console.error('No se pudo enviar el enlace de la GBD:', error);
      throw new ServiceUnavailableException('No pudimos enviar el correo. Inténtalo de nuevo en unos minutos.');
    }
    return { mensaje: `Te enviamos el enlace de la GBD a ${correo}.` };
  }
}
