import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import type { PeticionAutenticada } from '../auth/tipos';
import {
  CATEGORIAS_ELEMENTO,
  CategoriaElemento,
  ESTADOS_ELEMENTO,
  EstadoElemento,
  SUBCATEGORIAS_ELEMENTO,
  TODAS_LAS_SUBCATEGORIAS,
} from './elemento.entity';
import { DatosNuevoElemento, ElementosService } from './elementos.service';

function textoOpcional(valor: unknown, nombre: string): string | undefined {
  if (valor === undefined || valor === null || valor === '') return undefined;
  if (typeof valor !== 'string') throw new BadRequestException(`${nombre} debe ser texto.`);
  return valor.trim();
}

// Convierte "poste,pozo" en ["poste", "pozo"]. Acepta también el parámetro repetido.
function listaDeQuery(valor: unknown): string[] {
  const partes = Array.isArray(valor) ? valor : [valor];
  return partes
    .filter((p): p is string => typeof p === 'string')
    .flatMap((p) => p.split(','))
    .map((p) => p.trim())
    .filter((p) => p !== '');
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

  const categoria = datos.categoria as CategoriaElemento;
  const subcategoria = textoOpcional(datos.subcategoria, 'La subcategoría');
  if (subcategoria !== undefined) {
    const permitidas = SUBCATEGORIAS_ELEMENTO[categoria] ?? [];
    if (!permitidas.includes(subcategoria)) {
      throw new BadRequestException(
        permitidas.length > 0
          ? `La subcategoría de ${categoria} debe ser una de: ${permitidas.join(', ')}.`
          : `${categoria} no tiene subcategorías.`,
      );
    }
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
    categoria,
    subcategoria: subcategoria ?? null,
    cantidad: cantidad as number,
    estado: datos.estado as EstadoElemento | undefined,
    descripcion: textoOpcional(datos.descripcion, 'La descripción') ?? '',
    motivoUso: textoOpcional(datos.motivoUso, 'El motivo de uso') ?? '',
    ubicacion: textoOpcional(datos.ubicacion, 'La ubicación') ?? '',
  };
}

function validarIngreso(body: unknown) {
  const datos = (body ?? {}) as Record<string, unknown>;

  if (!CATEGORIAS_ELEMENTO.includes(datos.categoria as CategoriaElemento)) {
    throw new BadRequestException(`La categoría debe ser una de: ${CATEGORIAS_ELEMENTO.join(', ')}.`);
  }
  const categoria = datos.categoria as CategoriaElemento;

  const subcategoria = datos.subcategoria === undefined || datos.subcategoria === '' ? null : datos.subcategoria;
  if (subcategoria !== null) {
    const permitidas = SUBCATEGORIAS_ELEMENTO[categoria] ?? [];
    if (!permitidas.includes(subcategoria as string)) {
      throw new BadRequestException(
        permitidas.length > 0
          ? `La subcategoría de ${categoria} debe ser una de: ${permitidas.join(', ')}.`
          : `${categoria} no tiene subcategorías.`,
      );
    }
  }

  const detalles = textoOpcional(datos.detalles, 'Los detalles del elemento');
  if (!detalles) {
    throw new BadRequestException('Escribe los detalles del elemento, por ejemplo "Poste de 12 m".');
  }
  if (detalles.length > 120) {
    throw new BadRequestException('Los detalles no pueden tener más de 120 caracteres.');
  }

  const ubicacion = textoOpcional(datos.ubicacion, 'La ubicación');
  if (!ubicacion) {
    throw new BadRequestException('Indica la ubicación donde se guardará el elemento.');
  }

  return {
    categoria,
    subcategoria: subcategoria as string | null,
    detalles,
    ubicacion,
  };
}

@Controller('elementos')
@UseGuards(JwtAuthGuard)
export class ElementosController {
  constructor(private readonly elementos: ElementosService) {}

  @Get()
  consultar(
    @Query('texto') texto?: string,
    @Query('categoria') categoria?: string | string[],
    @Query('subcategoria') subcategoria?: string | string[],
    @Query('estado') estado?: string,
  ) {
    const categorias = listaDeQuery(categoria);
    const subcategorias = listaDeQuery(subcategoria);

    if (categorias.some((c) => !CATEGORIAS_ELEMENTO.includes(c as CategoriaElemento))) {
      throw new BadRequestException('Categoría no válida.');
    }
    if (subcategorias.some((s) => !TODAS_LAS_SUBCATEGORIAS.includes(s))) {
      throw new BadRequestException('Subcategoría no válida.');
    }
    if (estado && !ESTADOS_ELEMENTO.includes(estado as EstadoElemento)) {
      throw new BadRequestException('Estado no válido.');
    }

    return this.elementos.consultar({
      texto: textoOpcional(texto, 'El texto de búsqueda'),
      categorias: categorias as CategoriaElemento[],
      subcategorias,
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

  // Solo administradores: marcar un elemento como disponible o usado.
  @Patch(':id/estado')
  cambiarEstado(
    @Req() req: PeticionAutenticada,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: { estado?: unknown },
  ) {
    if (req.usuario?.rol !== 'admin') {
      throw new ForbiddenException('Solo un administrador puede cambiar el estado de un elemento.');
    }
    if (!ESTADOS_ELEMENTO.includes(body?.estado as EstadoElemento)) {
      throw new BadRequestException(`El estado debe ser uno de: ${ESTADOS_ELEMENTO.join(', ')}.`);
    }
    return this.elementos.cambiarEstado(id, body.estado as EstadoElemento);
  }

  // Ingreso de elementos desde la pantalla "Ingresar elementos".
  @Post('ingresar')
  ingresar(@Body() body: unknown) {
    return this.elementos.ingresar(validarIngreso(body));
  }
}
