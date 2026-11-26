import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { UsuarioEntity, RolUsuario } from './usuario.entity';

@Injectable()
export class UsuariosService {
  constructor(
    @InjectRepository(UsuarioEntity)
    private readonly repositorio: Repository<UsuarioEntity>,
  ) {}

  buscarPorCorreo(correo: string): Promise<UsuarioEntity | null> {
    return this.repositorio.findOneBy({ correo });
  }

  async crear(correo: string, claveHash: string, rol: RolUsuario = 'usuario') {
    const usuario = this.repositorio.create({ correo, claveHash, rol });
    return this.repositorio.save(usuario);
  }

  // Lista de cuentas para la gestión de administradores (sin datos sensibles).
  async listar() {
    const usuarios = await this.repositorio.find({ order: { creadoEn: 'ASC' } });
    return usuarios.map((u) => ({ correo: u.correo, rol: u.rol, creadoEn: u.creadoEn }));
  }

  async cambiarRol(correo: string, rol: RolUsuario): Promise<void> {
    await this.repositorio.update({ correo }, { rol });
  }

  // Cambia el rol de una cuenta. Reglas: la cuenta principal no puede cambiar de rol.
  async asignarRol(correo: string, rol: RolUsuario, principal: string | undefined) {
    const usuario = await this.buscarPorCorreo(correo);
    if (!usuario) {
      throw new NotFoundException('No existe una cuenta con ese correo.');
    }
    if (principal && usuario.correo === principal.trim().toLowerCase()) {
      throw new ForbiddenException('El rol del administrador principal no se puede cambiar.');
    }
    await this.cambiarRol(correo, rol);
    return { correo, rol };
  }
}
