// Sustituto de MailService para las pruebas: registra los correos en memoria
// en lugar de enviarlos por SMTP.
export interface CorreoDePrueba {
  destinatario: string;
  asunto: string;
  mensaje: string;
}

export const correosDePrueba: CorreoDePrueba[] = [];

export const mockMailService = {
  enviarCorreo: async (destinatario: string, asunto: string, mensaje: string) => {
    correosDePrueba.push({ destinatario, asunto, mensaje });
    return { messageId: 'prueba' };
  },
};
