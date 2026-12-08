import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { UsuarioEntity, RolUsuario } from './usuario.entity.js';

export type EstadoCuenta = 'activa' | 'deshabilitada' | 'pendiente';

// Una cuenta deshabilitada se ve así aunque esté pendiente; una pendiente espera que su dueño verifique su correo.
export function estadoDeCuenta(u: Pick<UsuarioEntity, 'habilitada' | 'correoVerificado'>): EstadoCuenta {
  if (!u.habilitada) return 'deshabilitada';
  return u.correoVerificado ? 'activa' : 'pendiente';
}

@Injectable()
export class UsuariosService {
  constructor(
    @InjectRepository(UsuarioEntity)
    private readonly repositorio: Repository<UsuarioEntity>,
  ) {}

  buscarPorCorreo(correo: string): Promise<UsuarioEntity | null> {
    return this.repositorio.findOneBy({ correo });
  }

  // Cuenta que espera la verificación del correo: todavía no tiene contraseña (hash vacío, que nunca coincide).
  async crearPendiente(correo: string, rol: RolUsuario = 'usuario') {
    const usuario = this.repositorio.create({ correo, claveHash: '', rol, correoVerificado: false });
    return this.repositorio.save(usuario);
  }

  // Habilita una cuenta pendiente: guarda su contraseña, la marca como verificada y anula el código usado.
  async habilitarCuenta(correo: string, claveHash: string, rol: RolUsuario): Promise<void> {
    await this.repositorio.update(
      { correo },
      {
        claveHash,
        rol,
        correoVerificado: true,
        recuperacionHash: null,
        recuperacionExpira: null,
        recuperacionIntentos: 0,
        // El código ya se usó: la espera entre códigos no debe frenar una recuperación futura de contraseña.
        recuperacionSolicitadaEn: null,
      },
    );
  }

  // Permite pedir un código de inmediato (por ejemplo, si no se pudo enviar el correo).
  async reiniciarEspera(correo: string): Promise<void> {
    await this.repositorio.update({ correo }, { recuperacionSolicitadaEn: null });
  }

  // Guarda un código de recuperación nuevo (con hash). Reemplaza al anterior y reinicia los intentos.
  async guardarRecuperacion(correo: string, hash: string, expira: Date, solicitadaEn: Date): Promise<void> {
    await this.repositorio.update(
      { correo },
      { recuperacionHash: hash, recuperacionExpira: expira, recuperacionIntentos: 0, recuperacionSolicitadaEn: solicitadaEn },
    );
  }

  // Cuenta un intento fallido con el código de recuperación.
  async sumarIntentoDeRecuperacion(correo: string): Promise<void> {
    await this.repositorio.increment({ correo }, 'recuperacionIntentos', 1);
  }

  // Cambia la contraseña y anula el código de recuperación, que sirve una sola vez.
  async cambiarClaveYLimpiarRecuperacion(correo: string, claveHash: string): Promise<void> {
    await this.repositorio.update(
      { correo },
      { claveHash, recuperacionHash: null, recuperacionExpira: null, recuperacionIntentos: 0 },
    );
  }

  // Lista de cuentas para la gestión de administradores (sin datos sensibles). Incluye las que esperan que su dueño las
  // active (pendientes) y las deshabilitadas, con su estado.
  async listar() {
    const usuarios = await this.repositorio.find({ order: { creadoEn: 'ASC' } });
    return usuarios.map((u) => ({
      correo: u.correo,
      rol: u.rol,
      creadoEn: u.creadoEn,
      habilitada: u.habilitada,
      estado: estadoDeCuenta(u),
    }));
  }

  // Habilita o deshabilita una cuenta. Las reglas de quién puede hacerlo están en el controlador.
  async cambiarHabilitada(correo: string, habilitada: boolean): Promise<void> {
    await this.repositorio.update({ correo }, { habilitada });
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
