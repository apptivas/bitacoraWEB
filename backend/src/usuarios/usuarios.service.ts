import { Injectable } from '@nestjs/common';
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
}
