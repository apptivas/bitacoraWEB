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
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

// Los archivos viven en backend/archivos (tanto en src/ como en dist/).
const CARPETA_MANUALES = join(__dirname, '..', '..', 'archivos', 'manuales');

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
