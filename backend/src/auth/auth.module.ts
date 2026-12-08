import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { MailModule } from '../mail/mail.module.js';
import { UsuariosModule } from '../usuarios/usuarios.module.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';
import { TurnstileService } from './turnstile.service.js';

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
  // El guardián consulta las cuentas (para cortar las sesiones de una cuenta deshabilitada o borrada), por eso los módulos que
  // lo usan también reciben UsuariosModule. AuthService lo usa la administración de cuentas.
  exports: [JwtModule, JwtAuthGuard, UsuariosModule, AuthService],
})
export class AuthModule {}
