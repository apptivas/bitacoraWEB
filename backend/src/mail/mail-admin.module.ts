import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { MailModule } from './mail.module.js';
import { MailController } from './mail.controller.js';

@Module({
  imports: [AuthModule, MailModule],
  controllers: [MailController],
})
export class MailAdminModule {}
