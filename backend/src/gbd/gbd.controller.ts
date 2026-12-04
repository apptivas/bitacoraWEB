import { Body, Controller, ForbiddenException, Get, HttpCode, Post, Put, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import type { PeticionAutenticada } from '../auth/tipos';
import { validarEnlaceGbd } from './gbd-enlace.reglas';
import { GbdService } from './gbd.service';

// Descarga de la GBD: el enlace no se muestra en pantalla, se envía por correo a quien lo pide. Solo el administrador
// lo ve y lo cambia.
@Controller('gbd')
@UseGuards(JwtAuthGuard)
export class GbdController {
  constructor(private readonly gbd: GbdService) {}

  // Cualquier usuario con sesión recibe el enlace en el correo de su cuenta.
  @Post('enlace')
  @HttpCode(200)
  enviarEnlace(@Req() req: PeticionAutenticada) {
    return this.gbd.enviarEnlace(req.usuario!.sub);
  }

  // Solo un administrador ve el enlace que se envía por correo.
  @Get('enlace')
  async verEnlace(@Req() req: PeticionAutenticada) {
    this.exigirAdministrador(req, 'ver');
    return this.gbd.detalle();
  }

  // Solo un administrador cambia el enlace que se envía por correo.
  @Put('enlace')
  async cambiarEnlace(@Req() req: PeticionAutenticada, @Body() cuerpo: unknown) {
    this.exigirAdministrador(req, 'cambiar');
    return this.gbd.guardarEnlace(validarEnlaceGbd(cuerpo), req.usuario!.sub);
  }

  private exigirAdministrador(req: PeticionAutenticada, accion: string) {
    if (req.usuario?.rol !== 'admin') {
      throw new ForbiddenException(`Solo un administrador puede ${accion} el enlace de la GBD.`);
    }
  }
}
