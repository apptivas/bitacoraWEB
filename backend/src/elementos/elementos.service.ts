import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ElementoEntity, CategoriaElemento, EstadoElemento } from './elemento.entity';

export interface FiltrosConsulta {
  texto?: string;
  categoria?: CategoriaElemento;
  estado?: EstadoElemento;
}

export type DatosNuevoElemento = Pick<ElementoEntity, 'codigo' | 'nombre' | 'categoria'> &
  Partial<Pick<ElementoEntity, 'cantidad' | 'descripcion' | 'estado' | 'motivoUso' | 'ubicacion'>>;

@Injectable()
export class ElementosService {
  constructor(
    @InjectRepository(ElementoEntity)
    private readonly repositorio: Repository<ElementoEntity>,
  ) {}

  // Consulta por texto libre (código, nombre, descripción o ubicación) y por categoría/estado.
  consultar(filtros: FiltrosConsulta): Promise<ElementoEntity[]> {
    const consulta = this.repositorio.createQueryBuilder('e');

    if (filtros.texto) {
      consulta.andWhere(
        `(LOWER(e.codigo) LIKE :texto OR LOWER(e.nombre) LIKE :texto
          OR LOWER(e.descripcion) LIKE :texto OR LOWER(e.ubicacion) LIKE :texto)`,
        { texto: `%${filtros.texto.toLowerCase()}%` },
      );
    }
    if (filtros.categoria) {
      consulta.andWhere('e.categoria = :categoria', { categoria: filtros.categoria });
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

  async crear(datos: DatosNuevoElemento): Promise<ElementoEntity> {
    if (await this.repositorio.findOneBy({ codigo: datos.codigo })) {
      throw new ConflictException('Ya existe un elemento con ese código.');
    }
    return this.repositorio.save(this.repositorio.create(datos));
  }
}
