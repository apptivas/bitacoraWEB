import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import {
  CATEGORIAS_ELEMENTO,
  CategoriaElemento,
  ESTADOS_ELEMENTO,
  EstadoElemento,
} from './elemento.entity';
import { DatosNuevoElemento, ElementosService } from './elementos.service';

function textoOpcional(valor: unknown, nombre: string): string | undefined {
  if (valor === undefined || valor === null || valor === '') return undefined;
  if (typeof valor !== 'string') throw new BadRequestException(`${nombre} debe ser texto.`);
  return valor.trim();
}

function validarNuevoElemento(body: unknown): DatosNuevoElemento {
  const datos = (body ?? {}) as Record<string, unknown>;

  const codigo = textoOpcional(datos.codigo, 'El código');
  const nombre = textoOpcional(datos.nombre, 'El nombre');
  if (!codigo || !nombre) {
    throw new BadRequestException('Debes indicar código y nombre del elemento.');
  }
  if (!CATEGORIAS_ELEMENTO.includes(datos.categoria as CategoriaElemento)) {
    throw new BadRequestException(`La categoría debe ser una de: ${CATEGORIAS_ELEMENTO.join(', ')}.`);
  }

  const cantidad = datos.cantidad ?? 1;
  if (!Number.isInteger(cantidad) || (cantidad as number) < 0) {
    throw new BadRequestException('La cantidad debe ser un número entero mayor o igual a 0.');
  }
  if (datos.estado !== undefined && !ESTADOS_ELEMENTO.includes(datos.estado as EstadoElemento)) {
    throw new BadRequestException(`El estado debe ser uno de: ${ESTADOS_ELEMENTO.join(', ')}.`);
  }

  return {
    codigo,
    nombre,
    categoria: datos.categoria as CategoriaElemento,
    cantidad: cantidad as number,
    estado: datos.estado as EstadoElemento | undefined,
    descripcion: textoOpcional(datos.descripcion, 'La descripción') ?? '',
    motivoUso: textoOpcional(datos.motivoUso, 'El motivo de uso') ?? '',
    ubicacion: textoOpcional(datos.ubicacion, 'La ubicación') ?? '',
  };
}

@Controller('elementos')
@UseGuards(JwtAuthGuard)
export class ElementosController {
  constructor(private readonly elementos: ElementosService) {}

  @Get()
  consultar(
    @Query('texto') texto?: string,
    @Query('categoria') categoria?: string,
    @Query('estado') estado?: string,
  ) {
    if (categoria && !CATEGORIAS_ELEMENTO.includes(categoria as CategoriaElemento)) {
      throw new BadRequestException('Categoría no válida.');
    }
    if (estado && !ESTADOS_ELEMENTO.includes(estado as EstadoElemento)) {
      throw new BadRequestException('Estado no válido.');
    }
    return this.elementos.consultar({
      texto: textoOpcional(texto, 'El texto de búsqueda'),
      categoria: categoria as CategoriaElemento | undefined,
      estado: estado as EstadoElemento | undefined,
    });
  }

  @Get(':id')
  obtener(@Param('id', ParseIntPipe) id: number) {
    return this.elementos.obtener(id);
  }

  @Post()
  crear(@Body() body: unknown) {
    return this.elementos.crear(validarNuevoElemento(body));
  }
}
