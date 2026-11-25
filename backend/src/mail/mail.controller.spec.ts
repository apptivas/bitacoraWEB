import { Test, TestingModule } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { MailController } from './mail.controller';
import { MailService } from './mail.service';

describe('MailController', () => {
  let controller: MailController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [MailController],
      providers: [
        { provide: MailService, useValue: { enviarCorreo: jest.fn() } },
        { provide: JwtService, useValue: {} },
      ],
    }).compile();

    controller = module.get<MailController>(MailController);
  });

  it('se crea correctamente', () => {
    expect(controller).toBeDefined();
  });
});
