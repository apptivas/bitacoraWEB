// Sustituto de MailService para las pruebas: registra los correos en memoria
// en lugar de enviarlos por SMTP.
export interface CorreoDePrueba {
  destinatario: string;
  asunto: string;
  mensaje: string;
  // Versión con diseño del correo, si la tiene.
  html?: string;
}

export const correosDePrueba: CorreoDePrueba[] = [];

export const mockMailService = {
  enviarCorreo: async (destinatario: string, asunto: string, mensaje: string, _adjuntos?: unknown[], html?: string) => {
    correosDePrueba.push({ destinatario, asunto, mensaje, html });
    return { messageId: 'prueba' };
  },
};
