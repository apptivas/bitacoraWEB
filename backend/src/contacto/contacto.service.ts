import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ContactoEntity } from './contacto.entity.js';

export interface DatosContacto {
  nombre: string;
  descripcion: string;
  correo: string;
  telefono: string;
}

// Lo que muestra la pantalla Contacto mientras nadie lo cambie.
export const CONTACTO_INICIAL: DatosContacto = {
  nombre: 'Ing. Xavier Flores',
  descripcion: 'Jefe de Geomática',
  correo: 'xavier.flores@elecgalapagos.com.ec',
  telefono: '+593 99 882 1783',
};

const ID_CONTACTO = 1;

@Injectable()
export class ContactoService {
  constructor(
    @InjectRepository(ContactoEntity)
    private readonly repositorio: Repository<ContactoEntity>,
  ) {}

  // El contacto guardado. La primera vez, se crea con los datos iniciales.
  async obtener(): Promise<ContactoEntity> {
    const guardado = await this.repositorio.findOneBy({ id: ID_CONTACTO });
    if (guardado) return guardado;
    return this.repositorio.save(this.repositorio.create({ id: ID_CONTACTO, ...CONTACTO_INICIAL }));
  }

  async actualizar(datos: DatosContacto): Promise<ContactoEntity> {
    await this.obtener();
    await this.repositorio.update({ id: ID_CONTACTO }, datos);
    return this.obtener();
  }
}
