import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { UsuariosAdminController } from './usuarios-admin.controller';
import { UsuariosModule } from './usuarios.module';

@Module({
  imports: [UsuariosModule, AuthModule],
  controllers: [UsuariosAdminController],
})
export class UsuariosAdminModule {}
