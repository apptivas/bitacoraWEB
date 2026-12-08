import { Test, TestingModule } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { MailController } from './mail.controller.js';
import { MailService } from './mail.service.js';
import { UsuariosService } from '../usuarios/usuarios.service.js';

describe('MailController', () => {
  let controller: MailController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [MailController],
      providers: [
        { provide: MailService, useValue: { enviarCorreo: jest.fn() } },
        { provide: JwtService, useValue: {} },
        // El guardián de sesión consulta las cuentas.
        { provide: UsuariosService, useValue: {} },
      ],
    }).compile();

    controller = module.get<MailController>(MailController);
  });

  it('se crea correctamente', () => {
    expect(controller).toBeDefined();
  });
});
