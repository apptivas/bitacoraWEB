import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module.js';
import { MailModule } from '../mail/mail.module.js';
import { GbdEnlaceEntity } from './gbd-enlace.entity.js';
import { GbdController } from './gbd.controller.js';
import { GbdService } from './gbd.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([GbdEnlaceEntity]), AuthModule, MailModule],
  controllers: [GbdController],
  providers: [GbdService],
})
export class GbdModule {}
