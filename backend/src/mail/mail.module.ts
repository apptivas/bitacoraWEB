import { Module } from '@nestjs/common';
import { MailService } from './mail.service.js';

// Solo el servicio de correo. El controlador de envío manual vive en MailAdminModule
// para evitar una dependencia circular con AuthModule (que también envía correos).
@Module({
  providers: [MailService],
  exports: [MailService],
})
export class MailModule {}
