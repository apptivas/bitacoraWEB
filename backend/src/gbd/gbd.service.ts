import { HttpException, HttpStatus, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { GbdEnlaceEntity } from './gbd-enlace.entity.js';
import { MailService } from '../mail/mail.service.js';
import { enlaceGbd } from '../mail/plantillas-correo.js';

// Enlace por defecto para descargar la GBD (archivo compartido en Google Drive). Lo que el administrador guarda desde el
// sistema tiene prioridad; después, GBD_ENLACE en backend/.env, y al final este.
export const ENLACE_GBD_POR_DEFECTO =
  'https://drive.google.com/file/d/1bITCmcDpRCCwZNiUgyAbBSvVNp08zWoH/view?usp=sharing';

// Tiempo mínimo entre dos envíos al mismo usuario, para no llenar su correo.
export const ESPERA_ENTRE_ENVIOS_SEGUNDOS = 60;

const ID_ENLACE = 1;

export function enlaceConfigurado(): string {
  const configurado = process.env.GBD_ENLACE?.trim();
  return configurado ? configurado : ENLACE_GBD_POR_DEFECTO;
}

@Injectable()
export class GbdService {
  // Cuándo se envió el último enlace a cada correo.
  private readonly ultimoEnvio = new Map<string, number>();

  constructor(
    private readonly mail: MailService,
    @InjectRepository(GbdEnlaceEntity)
    private readonly repositorio: Repository<GbdEnlaceEntity>,
  ) {}

  // Enlace vigente: el que guardó el administrador o, si no hay, el del .env o el de por defecto.
  async enlaceVigente(): Promise<string> {
    const guardado = await this.repositorio.findOneBy({ id: ID_ENLACE });
    return guardado ? guardado.enlace : enlaceConfigurado();
  }

  // Lo que ve el administrador en la pantalla de edición.
  async detalle(): Promise<{ enlace: string; actualizadoEn: Date | null; actualizadoPor: string; personalizado: boolean }> {
    const guardado = await this.repositorio.findOneBy({ id: ID_ENLACE });
    if (!guardado) return { enlace: enlaceConfigurado(), actualizadoEn: null, actualizadoPor: '', personalizado: false };
    return { enlace: guardado.enlace, actualizadoEn: guardado.actualizadoEn, actualizadoPor: guardado.actualizadoPor, personalizado: true };
  }

  async guardarEnlace(enlace: string, correoAdmin: string) {
    await this.repositorio.save(this.repositorio.create({ id: ID_ENLACE, enlace, actualizadoPor: correoAdmin }));
    return this.detalle();
  }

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
    const plantilla = enlaceGbd(correo, await this.enlaceVigente());
    try {
      await this.mail.enviarCorreo(correo, plantilla.asunto, plantilla.mensaje, [], plantilla.html);
    } catch (error) {
      // Sin el correo no hubo envío: se permite intentarlo de nuevo enseguida.
      this.ultimoEnvio.delete(correo);
      console.error('No se pudo enviar el enlace de la GBD:', error);
      throw new ServiceUnavailableException('No pudimos enviar el correo. Inténtalo de nuevo en unos minutos.');
    }
    return { mensaje: `Te enviamos el enlace de la GBD a ${correo}.` };
  }
}
