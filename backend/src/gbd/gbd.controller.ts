import { Controller, HttpCode, Post, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import type { PeticionAutenticada } from '../auth/tipos';
import { GbdService } from './gbd.service';

// Descarga de la GBD: el enlace no se muestra en pantalla, se envía por correo a quien lo pide.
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
}
