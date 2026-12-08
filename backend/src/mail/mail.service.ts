
import {
  Injectable,
  InternalServerErrorException,
} from '@nestjs/common';

import { ConfigService } from '@nestjs/config';
import { createTransport, Transporter } from 'nodemailer';
import { CID_LOGO, contenidoDelLogo } from './correo-html.js';

// Archivo adjunto de un correo, por ejemplo el reporte PDF de una solicitud.
export interface AdjuntoCorreo {
  nombre: string;
  contenido: Buffer;
  tipo: string;
}

@Injectable()
export class MailService {
  private transporter: Transporter;
  private correoRemitente: string;

  constructor(private configService: ConfigService) {
    const usuario = this.configService.get<string>('SMTP_USER');
    const clave = this.configService.get<string>('SMTP_PASS');

    if (!usuario || !clave) {
      throw new Error('Faltan las credenciales SMTP en el archivo .env');
    }

    this.correoRemitente = usuario;

    this.transporter = createTransport({
      host: this.configService.get<string>('SMTP_HOST'),
      port: Number(this.configService.get<string>('SMTP_PORT') ?? 587),
      secure: false,
      auth: {
        user: usuario,
        pass: clave,
      },
    });
  }

  async enviarCorreo(
    destinatario: string,
    asunto: string,
    mensaje: string,
    adjuntos: AdjuntoCorreo[] = [],
    // Versión con diseño del correo. Si viene, lleva el logotipo de ELECGALAPAGOS S.A. incrustado; `mensaje` queda como
    // texto plano para los clientes que no muestran HTML.
    html?: string,
  ) {
    try {
      const logo = html ? contenidoDelLogo() : null;
      const archivos = [
        ...adjuntos.map((a) => ({ filename: a.nombre, content: a.contenido, contentType: a.tipo })),
        ...(logo ? [{ filename: 'logo-elecgalapagos.png', content: logo, contentType: 'image/png', cid: CID_LOGO }] : []),
      ];
      const resultado = await this.transporter.sendMail({
        from: `"Bitácora" <${this.correoRemitente}>`,
        to: destinatario,
        subject: asunto,
        text: mensaje,
        ...(html ? { html } : {}),
        ...(archivos.length > 0 ? { attachments: archivos } : {}),
      });

      // Registro de la respuesta del servidor SMTP: direcciones aceptadas y rechazadas.
      console.log(
        `Correo "${asunto}" para ${destinatario}: aceptado=${JSON.stringify(resultado.accepted)}, rechazado=${JSON.stringify(resultado.rejected)}, respuesta=${resultado.response}`,
      );

      return {
        messageId: resultado.messageId,
      };
    } catch (error) {
      console.error('Error enviando correo:', error);

      throw new InternalServerErrorException(
        'No se pudo enviar el correo.',
      );
    }
  }
}
