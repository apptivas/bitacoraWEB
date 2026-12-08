import {
  Controller,
  Get,
  NotFoundException,
  Res,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { createReadStream, existsSync } from 'node:fs';
import { join } from 'node:path';
import type { Response } from 'express';
import { carpetaArchivos } from '../archivos.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';

// Los archivos viven en backend/archivos (desde src/, dist/ o el paquete de Vercel).
const CARPETA_MANUALES = carpetaArchivos('manuales');

const MANUALES = {
  etiquetado: {
    archivo: 'manual-etiquetado-nuevos-elementos.pdf',
    nombreDescarga: 'Manual de etiquetado de nuevos elementos.pdf',
  },
} as const;

@Controller('manuales')
@UseGuards(JwtAuthGuard)
export class ManualesController {
  @Get('etiquetado')
  descargarEtiquetado(@Res({ passthrough: true }) res: Response) {
    return this.enviar(res, MANUALES.etiquetado);
  }

  private enviar(res: Response, manual: { archivo: string; nombreDescarga: string }) {
    const ruta = join(CARPETA_MANUALES, manual.archivo);
    if (!existsSync(ruta)) {
      throw new NotFoundException('El manual no está disponible en el servidor.');
    }

    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${manual.nombreDescarga}"`,
    });
    return new StreamableFile(createReadStream(ruta));
  }
}
