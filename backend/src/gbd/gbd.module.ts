import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { MailModule } from '../mail/mail.module';
import { GbdController } from './gbd.controller';
import { GbdService } from './gbd.service';

@Module({
  imports: [AuthModule, MailModule],
  controllers: [GbdController],
  providers: [GbdService],
})
export class GbdModule {}
