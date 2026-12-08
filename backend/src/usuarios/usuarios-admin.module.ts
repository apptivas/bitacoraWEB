import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { UsuariosAdminController } from './usuarios-admin.controller.js';
import { UsuariosModule } from './usuarios.module.js';

@Module({
  imports: [UsuariosModule, AuthModule],
  controllers: [UsuariosAdminController],
})
export class UsuariosAdminModule {}
