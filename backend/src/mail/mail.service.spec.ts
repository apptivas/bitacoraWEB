import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { MailService } from './mail.service';

describe('MailService', () => {
  let service: MailService;

  const configPrueba: Record<string, string> = {
    SMTP_HOST: 'smtp.example.com',
    SMTP_PORT: '587',
    SMTP_USER: 'bitacora@example.com',
    SMTP_PASS: 'clave-de-prueba',
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MailService,
        { provide: ConfigService, useValue: { get: (clave: string) => configPrueba[clave] } },
      ],
    }).compile();

    service = module.get<MailService>(MailService);
  });

  it('se crea con las credenciales SMTP', () => {
    expect(service).toBeDefined();
  });

  it('envía el correo con el remitente configurado y devuelve el id del mensaje', async () => {
    const sendMail = jest.fn().mockResolvedValue({ messageId: 'id-123' });
    (service as unknown as { transporter: { sendMail: typeof sendMail } }).transporter = { sendMail };

    const resultado = await service.enviarCorreo('destino@example.com', 'Asunto', 'Mensaje');

    expect(resultado).toEqual({ messageId: 'id-123' });
    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        from: '"Bitácora" <bitacora@example.com>',
        to: 'destino@example.com',
        subject: 'Asunto',
        text: 'Mensaje',
      }),
    );
  });
});
