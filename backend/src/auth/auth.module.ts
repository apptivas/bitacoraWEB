import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { MailModule } from '../mail/mail.module';
import { UsuariosModule } from '../usuarios/usuarios.module';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './jwt-auth.guard';
import { TurnstileService } from './turnstile.service';

@Module({
  imports: [
    UsuariosModule,
    MailModule,
    JwtModule.register({
      secret: process.env.JWT_SECRET ?? 'bitacora-desarrollo-cambiar',
      signOptions: { expiresIn: '8h' },
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtAuthGuard, TurnstileService],
  exports: [JwtModule, JwtAuthGuard],
})
export class AuthModule {}
