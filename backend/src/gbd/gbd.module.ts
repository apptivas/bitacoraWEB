import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { MailModule } from '../mail/mail.module';
import { GbdEnlaceEntity } from './gbd-enlace.entity';
import { GbdController } from './gbd.controller';
import { GbdService } from './gbd.service';

@Module({
  imports: [TypeOrmModule.forFeature([GbdEnlaceEntity]), AuthModule, MailModule],
  controllers: [GbdController],
  providers: [GbdService],
})
export class GbdModule {}
