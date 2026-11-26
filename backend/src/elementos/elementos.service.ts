import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, Repository } from 'typeorm';
import { ElementoEntity, CategoriaElemento, EstadoElemento } from './elemento.entity';


export interface FiltrosConsulta {
  texto?: string;
  categorias?: CategoriaElemento[];
  subcategorias?: string[];
  estado?: EstadoElemento;
}

export type DatosNuevoElemento = Pick<ElementoEntity, 'codigo' | 'nombre' | 'categoria'> &
  Partial<
    Pick<ElementoEntity, 'cantidad' | 'descripcion' | 'estado' | 'motivoUso' | 'ubicacion' | 'subcategoria'>
  >;

@Injectable()
export class ElementosService {
  constructor(
    @InjectRepository(ElementoEntity)
    private readonly repositorio: Repository<ElementoEntity>,
  ) {}

  // Texto libre + estado, y un filtro de categorías/subcategorías en el que cada elemento
  // cumple si su categoría está seleccionada o si su subcategoría lo está (uniones).
  consultar(filtros: FiltrosConsulta): Promise<ElementoEntity[]> {
    const consulta = this.repositorio.createQueryBuilder('e');

    if (filtros.texto) {
      consulta.andWhere(
        `(LOWER(e.codigo) LIKE :texto OR LOWER(e.nombre) LIKE :texto
          OR LOWER(e.descripcion) LIKE :texto OR LOWER(e.ubicacion) LIKE :texto)`,
        { texto: `%${filtros.texto.toLowerCase()}%` },
      );
    }

    const categorias = filtros.categorias ?? [];
    const subcategorias = filtros.subcategorias ?? [];
    if (categorias.length > 0 || subcategorias.length > 0) {
      consulta.andWhere(
        new Brackets((grupo) => {
          if (categorias.length > 0) {
            grupo.orWhere('e.categoria IN (:...categorias)', { categorias });
          }
          if (subcategorias.length > 0) {
            grupo.orWhere('e.subcategoria IN (:...subcategorias)', { subcategorias });
          }
        }),
      );
    }

    if (filtros.estado) {
      consulta.andWhere('e.estado = :estado', { estado: filtros.estado });
    }

    return consulta.orderBy('e.codigo', 'ASC').getMany();
  }

  async obtener(id: number): Promise<ElementoEntity> {
    const elemento = await this.repositorio.findOneBy({ id });
    if (!elemento) {
      throw new NotFoundException('No existe un elemento con ese identificador.');
    }
    return elemento;
  }

  // Marca un elemento como disponible o usado. Un elemento usado no regresa a la bodega.
  async cambiarEstado(id: number, estado: EstadoElemento): Promise<ElementoEntity> {
    const elemento = await this.obtener(id);
    elemento.estado = estado;
    return this.repositorio.save(elemento);
  }

  async crear(datos: DatosNuevoElemento): Promise<ElementoEntity> {
    if (datos.codigo && (await this.repositorio.findOneBy({ codigo: datos.codigo }))) {
      throw new ConflictException('Ya existe un elemento con ese código.');
    }
    return this.repositorio.save(this.repositorio.create(datos));
  }

  // Ingreso desde la pantalla: el elemento entra al inventario disponible y sin código todavía.
  ingresar(datos: {
    categoria: CategoriaElemento;
    subcategoria: string | null;
    detalles: string;
    ubicacion: string;
  }): Promise<ElementoEntity> {
    return this.repositorio.save(
      this.repositorio.create({
        codigo: null,
        nombre: datos.detalles,
        categoria: datos.categoria,
        subcategoria: datos.subcategoria,
        cantidad: 1,
        descripcion: datos.detalles,
        estado: 'disponible',
        ubicacion: datos.ubicacion,
      }),
    );
  }
}
