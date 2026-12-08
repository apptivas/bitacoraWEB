
import {
  Controller,
  Get,
  Post,
  Body,
  BadRequestException,
} from '@nestjs/common';

import { ArreglosService } from './arreglos.service.js';

@Controller('arreglos')
export class ArreglosController {
  constructor(
    private readonly arreglosService: ArreglosService,
  ) {}

  @Post()
  create(@Body() body: unknown) {
    if (
      !Array.isArray(body) ||
      !body.every(
        (valor) =>
          typeof valor === 'number' &&
          Number.isFinite(valor),
      )
    ) {
      throw new BadRequestException(
        'Debes enviar un arreglo de números.',
      );
    }

    return this.arreglosService.create(body as number[]);
  }

  @Get()
  findAll() {
    return this.arreglosService.findAll();
  }
}
