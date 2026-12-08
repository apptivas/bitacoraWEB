
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ArregloEntity } from './arreglo.entity.js';

@Injectable()
export class ArreglosService {
  constructor(
    @InjectRepository(ArregloEntity)
    private readonly repository: Repository<ArregloEntity>,
  ) {}

  // POST: guardar un arreglo
  async create(valores: number[]) {
    const registro = this.repository.create({
      valores: JSON.stringify(valores),
    });

    const guardado = await this.repository.save(registro);

    return {
      id: guardado.id,
      valores,
    };
  }

  // GET: consultar todos los arreglos
  async findAll() {
    const registros = await this.repository.find({
      order: { id: 'ASC' },
    });

    return registros.map((registro) => ({
      id: registro.id,
      valores: JSON.parse(registro.valores) as number[],
    }));
  }
}
