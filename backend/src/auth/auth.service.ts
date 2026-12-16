import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { randomInt } from 'node:crypto';
import { MailService } from '../mail/mail.service.js';
import { bienvenida, claveActualizada, codigoRecuperacion, claveTemporalPorAdministrador, codigoVerificacion } from '../mail/plantillas-correo.js';
import { UsuariosService } from '../usuarios/usuarios.service.js';
import { RolUsuario, UsuarioEntity } from '../usuarios/usuario.entity.js';
import { claveNuevaValida, generarClaveTemporal, generarHash, MENSAJE_CLAVE_INVALIDA, verificarClave } from './clave.js';

export const DOMINIO_CORREO = '@elecgalapagos.com.ec';

// Interruptor temporal para pruebas: con PERMITIR_CUALQUIER_CORREO=true en backend/.env
// se aceptan correos de cualquier dominio. Quitarlo (o ponerlo en false) restaura la restricción.
export function dominioRestringido(): boolean {
  return process.env.PERMITIR_CUALQUIER_CORREO !== 'true';
}

// Cuenta administradora principal, configurada en backend/.env (ADMINISTRADOR_PRINCIPAL).
// Se crea con rol admin y no puede perder ese rol.
export function esAdministradorPrincipal(correo: string): boolean {
  const principal = process.env.ADMINISTRADOR_PRINCIPAL?.trim().toLowerCase();
  return !!principal && correo.trim().toLowerCase() === principal;
}

// Regla de acceso a la parte privada: con la restricción activa solo entran correos institucionales
// y los administradores (que pueden tener cualquier dominio).
export function puedeAccederAlSistema(correo: string, rol?: string): boolean {
  if (!dominioRestringido() || rol === 'admin' || esAdministradorPrincipal(correo)) return true;
  const normalizado = correo.trim().toLowerCase();
  return normalizado.endsWith(DOMINIO_CORREO) && normalizado.length > DOMINIO_CORREO.length;
}

export const MENSAJE_ACCESO_RESTRINGIDO =
  `Esta cuenta no tiene acceso al sistema. Usa tu correo ${DOMINIO_CORREO}.`;

const FORMATO_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Recuperación de contraseña: un código de 6 dígitos por correo, de un solo uso.
export const CODIGO_VIGENCIA_MINUTOS = 15;
export const INTENTOS_MAXIMOS_CODIGO = 5;
// Mientras pasa este tiempo desde el último código, no se envía otro (evita llenar el correo de alguien).
export const ESPERA_ENTRE_CODIGOS_SEGUNDOS = 60;
// Mismo mensaje para cualquier fallo del código: no se revela si la cuenta existe ni qué falló.
export const MENSAJE_CODIGO_INVALIDO = 'El código no es válido o ya venció. Pide uno nuevo.';
export const MENSAJE_CUENTA_DESHABILITADA = 'Tu cuenta está deshabilitada. Comunícate con el administrador (opción "Contacto").';
export const MENSAJE_CUENTA_PENDIENTE = 'Tu cuenta todavía no está habilitada. Verifica tu correo desde "Crear cuenta".';
export const MENSAJE_RECUPERACION_SOLICITADA = `Si el correo está registrado, te enviamos un código de 6 dígitos. Vence en ${CODIGO_VIGENCIA_MINUTOS} minutos.`;

export interface DatosSesion {
  correo: string;
  rol: RolUsuario;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly usuarios: UsuariosService,
    private readonly jwt: JwtService,
    private readonly mail: MailService,
  ) {}

  // Cuenta nueva, paso 1: valida el correo y le envía un código de 6 dígitos. La cuenta queda pendiente (sin contraseña y
  // sin poder ingresar) hasta que su dueño escriba el código y elija la contraseña (confirmarRegistro).
  async solicitarRegistro(correo: string) {
    const correoNormalizado = this.normalizarCorreo(correo);

    const esPrincipal = esAdministradorPrincipal(correoNormalizado);
    this.validarCorreoDeCuenta(correoNormalizado);

    let usuario = await this.usuarios.buscarPorCorreo(correoNormalizado);
    if (usuario && !usuario.habilitada) {
      throw new ConflictException(MENSAJE_CUENTA_DESHABILITADA);
    }
    if (usuario?.correoVerificado) {
      throw new ConflictException('Ya existe una cuenta con ese correo.');
    }
    usuario ??= await this.usuarios.crearPendiente(correoNormalizado, esPrincipal ? 'admin' : 'usuario');

    // Si ya se envió un código hace menos de un minuto, no se envía otro: el anterior sigue valiendo.
    const codigo = await this.generarCodigo(usuario);
    if (codigo) {
      const plantilla = codigoVerificacion(usuario.correo, codigo, CODIGO_VIGENCIA_MINUTOS);
      try {
        await this.mail.enviarCorreo(usuario.correo, plantilla.asunto, plantilla.mensaje, [], plantilla.html);
      } catch (error) {
        // Quien se registra necesita saberlo: sin el correo no puede seguir. Se permite pedirlo de nuevo enseguida.
        console.error('No se pudo enviar el código de verificación:', error);
        await this.usuarios.reiniciarEspera(usuario.correo);
        throw new ServiceUnavailableException(
          'No pudimos enviar el correo de verificación. Inténtalo de nuevo en unos minutos.',
        );
      }
    }
    return {
      mensaje: `Te enviamos un código de 6 dígitos a ${correoNormalizado}. Vence en ${CODIGO_VIGENCIA_MINUTOS} minutos.`,
    };
  }

  // Reglas del correo de una cuenta nueva: con la restricción activa, el del dominio institucional; si no, un correo con
  // formato válido. La cuenta principal puede tener cualquier dominio.
  private validarCorreoDeCuenta(correoNormalizado: string): void {
    if (dominioRestringido() && !esAdministradorPrincipal(correoNormalizado)) {
      const esDominioValido =
        correoNormalizado.endsWith(DOMINIO_CORREO) && correoNormalizado.length > DOMINIO_CORREO.length;
      if (!esDominioValido) {
        throw new BadRequestException(`El correo debe terminar en ${DOMINIO_CORREO}.`);
      }
    } else if (!FORMATO_CORREO.test(correoNormalizado)) {
      throw new BadRequestException('Escribe un correo válido.');
    }
  }

  // Un administrador ayuda a un usuario que olvidó su contraseña: el sistema genera una contraseña temporal, la guarda
  // (con hash), anula cualquier código de recuperación pendiente y se la envía al correo de la cuenta. También se le
  // devuelve al administrador, una sola vez, por si debe dársela por otro medio. Las reglas de quién puede hacerlo las
  // revisa el controlador; aquí solo se exige que la cuenta esté activa. Si el correo falla, la contraseña ya cambió y
  // se indica.
  async restablecerClaveDeCuenta(correo: string) {
    const usuario = await this.usuarios.buscarPorCorreo(this.normalizarCorreo(correo));
    if (!usuario) {
      throw new NotFoundException('No existe una cuenta con ese correo.');
    }
    if (!usuario.correoVerificado) {
      throw new ConflictException('Esa cuenta todavía no fue activada: su dueño debe terminar de crearla.');
    }
    if (!usuario.habilitada) {
      throw new ConflictException('Esa cuenta está deshabilitada: habilítala primero.');
    }

    const claveTemporal = generarClaveTemporal();
    await this.usuarios.cambiarClaveYLimpiarRecuperacion(usuario.correo, await generarHash(claveTemporal));

    const plantilla = claveTemporalPorAdministrador(usuario.correo, claveTemporal);
    let correoEnviado = true;
    try {
      await this.mail.enviarCorreo(usuario.correo, plantilla.asunto, plantilla.mensaje, [], plantilla.html);
    } catch (error) {
      correoEnviado = false;
      console.error('No se pudo enviar la contraseña temporal:', error);
    }
    return { correo: usuario.correo, claveTemporal, correoEnviado };
  }

  // Cuenta nueva, paso 2: con el código recibido se verifica el correo, se elige la contraseña y se habilita la cuenta.
  async confirmarRegistro(correo: string, codigo: string, clave: string) {
    const correoNormalizado = this.normalizarCorreo(correo);
    const codigoLimpio = codigo.trim();
    if (!/^\d{6}$/.test(codigoLimpio)) {
      throw new BadRequestException(MENSAJE_CODIGO_INVALIDO);
    }
    if (!claveNuevaValida(clave)) {
      throw new BadRequestException(MENSAJE_CLAVE_INVALIDA);
    }

    const usuario = await this.usuarios.buscarPorCorreo(correoNormalizado);
    if (!usuario || usuario.correoVerificado || !usuario.habilitada || !(await this.codigoCorrecto(usuario, codigoLimpio))) {
      throw new BadRequestException(MENSAJE_CODIGO_INVALIDO);
    }

    const rol: RolUsuario = esAdministradorPrincipal(usuario.correo) ? 'admin' : 'usuario';
    await this.usuarios.habilitarCuenta(usuario.correo, await generarHash(clave), rol);
    await this.enviarBienvenida(usuario.correo);
    return this.emitirSesion({ correo: usuario.correo, rol });
  }

  // Si el correo falla, la cuenta ya existe: solo se registra el error.
  private async enviarBienvenida(correo: string): Promise<void> {
    const plantilla = bienvenida(correo);
    try {
      await this.mail.enviarCorreo(correo, plantilla.asunto, plantilla.mensaje, [], plantilla.html);
    } catch (error) {
      console.error('No se pudo enviar el correo de bienvenida:', error);
    }
  }

  async iniciarSesion(correo: string, clave: string) {
    const usuario = await this.usuarios.buscarPorCorreo(this.normalizarCorreo(correo));
    // Una cuenta que no verificó su correo aún no tiene contraseña: se le indica cómo terminar de crearla.
    if (usuario && !usuario.correoVerificado) {
      throw new ForbiddenException(MENSAJE_CUENTA_PENDIENTE);
    }
    const coincide = usuario ? await verificarClave(clave, usuario.claveHash) : false;

    if (!usuario || !coincide) {
      throw new UnauthorizedException('Correo o contraseña incorrectos.');
    }
    // La contraseña es correcta: se avisa por qué no entra. Antes no se dice nada, para no revelar el estado de la cuenta.
    if (!usuario.habilitada) {
      throw new ForbiddenException(MENSAJE_CUENTA_DESHABILITADA);
    }
    // La cuenta principal siempre es administradora, aunque se hubiera creado antes de configurarla.
    if (esAdministradorPrincipal(usuario.correo) && usuario.rol !== 'admin') {
      await this.usuarios.cambiarRol(usuario.correo, 'admin');
      usuario.rol = 'admin';
    }
    if (!puedeAccederAlSistema(usuario.correo, usuario.rol)) {
      throw new ForbiddenException(MENSAJE_ACCESO_RESTRINGIDO);
    }
    return this.emitirSesion({ correo: usuario.correo, rol: usuario.rol });
  }

  // Envía un código de 6 dígitos al correo de la cuenta. La respuesta es la misma exista o no la cuenta, para no revelar
  // qué correos están registrados.
  async solicitarRecuperacion(correo: string) {
    const correoNormalizado = this.normalizarCorreo(correo);
    if (!FORMATO_CORREO.test(correoNormalizado)) {
      throw new BadRequestException('Escribe un correo válido.');
    }

    const usuario = await this.usuarios.buscarPorCorreo(correoNormalizado);
    if (usuario?.correoVerificado && usuario.habilitada && puedeAccederAlSistema(usuario.correo, usuario.rol)) {
      const codigo = await this.generarCodigo(usuario);
      if (codigo) {
        // Sin esperar el envío: así la respuesta tarda lo mismo con o sin cuenta.
        const plantilla = codigoRecuperacion(usuario.correo, codigo, CODIGO_VIGENCIA_MINUTOS);
        await this.enviarSinFallar(usuario.correo, plantilla, 'el código de recuperación');
      }
    }
    return { mensaje: MENSAJE_RECUPERACION_SOLICITADA };
  }

  // Cambia la contraseña con el código recibido. El código sirve una sola vez y tiene un máximo de intentos.
  async restablecerClave(correo: string, codigo: string, clave: string) {
    const correoNormalizado = this.normalizarCorreo(correo);
    const codigoLimpio = codigo.trim();
    if (!/^\d{6}$/.test(codigoLimpio)) {
      throw new BadRequestException(MENSAJE_CODIGO_INVALIDO);
    }
    if (!claveNuevaValida(clave)) {
      throw new BadRequestException(MENSAJE_CLAVE_INVALIDA);
    }

    const usuario = await this.usuarios.buscarPorCorreo(correoNormalizado);
    if (
      !usuario ||
      !usuario.correoVerificado ||
      !usuario.habilitada ||
      !puedeAccederAlSistema(usuario.correo, usuario.rol) ||
      !(await this.codigoCorrecto(usuario, codigoLimpio))
    ) {
      throw new BadRequestException(MENSAJE_CODIGO_INVALIDO);
    }

    await this.usuarios.cambiarClaveYLimpiarRecuperacion(usuario.correo, await generarHash(clave));
    await this.enviarSinFallar(usuario.correo, claveActualizada(usuario.correo), 'el aviso de cambio de contraseña');
    return { mensaje: 'Tu contraseña fue actualizada. Ya puedes iniciar sesión.' };
  }

  // Genera un código de 6 dígitos para la cuenta y lo guarda con hash. Devuelve null si ya se pidió uno hace menos de
  // ESPERA_ENTRE_CODIGOS_SEGUNDOS (el anterior sigue valiendo).
  private async generarCodigo(usuario: UsuarioEntity): Promise<string | null> {
    const ahora = Date.now();
    const ultimo = usuario.recuperacionSolicitadaEn?.getTime() ?? 0;
    if (ahora - ultimo < ESPERA_ENTRE_CODIGOS_SEGUNDOS * 1000) return null;

    const codigo = String(randomInt(0, 1_000_000)).padStart(6, '0');
    await this.usuarios.guardarRecuperacion(
      usuario.correo,
      await generarHash(codigo),
      new Date(ahora + CODIGO_VIGENCIA_MINUTOS * 60_000),
      new Date(ahora),
    );
    return codigo;
  }

  // Comprueba el código escrito contra el guardado: debe estar vigente y con intentos disponibles. Cada error cuenta un
  // intento. El código se anula al usarlo bien (lo hace quien llama al cambiar la contraseña o habilitar la cuenta).
  private async codigoCorrecto(usuario: UsuarioEntity, codigo: string): Promise<boolean> {
    const vigente =
      !!usuario.recuperacionHash &&
      !!usuario.recuperacionExpira &&
      usuario.recuperacionExpira.getTime() > Date.now() &&
      usuario.recuperacionIntentos < INTENTOS_MAXIMOS_CODIGO;
    if (!vigente || !usuario.recuperacionHash) return false;
    if (await verificarClave(codigo, usuario.recuperacionHash)) return true;
    await this.usuarios.sumarIntentoDeRecuperacion(usuario.correo);
    return false;
  }

  // Si el correo falla, lo ocurrido ya quedó guardado: solo se registra el error.
  private async enviarSinFallar(correo: string, plantilla: { asunto: string; mensaje: string; html?: string }, que: string): Promise<void> {
    try {
      await this.mail.enviarCorreo(correo, plantilla.asunto, plantilla.mensaje, [], plantilla.html);
    } catch (error) {
      console.error(`No se pudo enviar ${que}:`, error);
    }
  }

  private normalizarCorreo(correo: string): string {
    return correo.trim().toLowerCase();
  }

  private emitirSesion(datos: DatosSesion) {
    const token = this.jwt.sign({ sub: datos.correo, rol: datos.rol });
    return { token, usuario: datos };
  }
}
