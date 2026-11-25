import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { MailModule } from './mail.module';
import { MailController } from './mail.controller';

@Module({
  imports: [AuthModule, MailModule],
  controllers: [MailController],
})
export class MailAdminModule {}
