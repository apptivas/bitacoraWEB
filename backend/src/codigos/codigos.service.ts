import { ConflictException, Injectable } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { ElementoEntity } from '../elementos/elemento.entity';
import { SolicitudEntity } from '../solicitudes/solicitud.entity';
import { ContadorCodigoEntity } from './contador-codigo.entity';

// Categorías que reciben código de identificación, según el manual de etiquetado.
export const CATEGORIAS_CON_CODIGO = ['poste', 'transformador', 'gabinete', 'pozo'] as const;
export type CategoriaConCodigo = (typeof CATEGORIAS_CON_CODIGO)[number];

// Primer número a asignar en cada categoría: continúa donde terminó el registro del Excel
// (poste 143532, transformador 2061, pozo 550). Gabinetes no tiene registro: empieza en 1.
export const INICIO_SECUENCIA: Readonly<Record<CategoriaConCodigo, number>> = {
  poste: 143533,
  transformador: 2062,
  gabinete: 1,
  pozo: 551,
};

// Postes: 6 dígitos sin prefijo. Transformadores, gabinetes y pozos: EEPG + 4 dígitos.
export function formatearCodigo(categoria: CategoriaConCodigo, numero: number): string {
  if (categoria === 'poste') return String(numero).padStart(6, '0');
  return `EEPG${String(numero).padStart(4, '0')}`;
}

const LIMITE: Readonly<Record<CategoriaConCodigo, number>> = {
  poste: 999999,
  transformador: 9999,
  gabinete: 9999,
  pozo: 9999,
};

@Injectable()
export class CodigosService {
  // Reserva `cantidad` números consecutivos de la categoría y devuelve sus códigos.
  // Se ejecuta dentro de la transacción del llamador, así el contador no queda a medias.
  async generar(
    manager: EntityManager,
    categoria: CategoriaConCodigo,
    cantidad: number,
  ): Promise<string[]> {
    const contadores = manager.getRepository(ContadorCodigoEntity);
    let contador = await contadores.findOneBy({ categoria });
    if (!contador) {
      contador = contadores.create({ categoria, siguiente: INICIO_SECUENCIA[categoria] });
    }

    const inicio = contador.siguiente;
    const fin = inicio + cantidad;
    if (fin - 1 > LIMITE[categoria]) {
      throw new ConflictException(`No quedan códigos disponibles para ${categoria}.`);
    }

    contador.siguiente = fin;
    await contadores.save(contador);

    const codigos: string[] = [];
    for (let n = inicio; n < fin; n++) codigos.push(formatearCodigo(categoria, n));
    return codigos;
  }

  // Genera los códigos de una solicitud, crea un elemento usado por cada unidad y deja los
  // códigos guardados en la solicitud. Devuelve [] si la categoría no lleva código.
  async asignarParaSolicitud(manager: EntityManager, solicitud: SolicitudEntity): Promise<string[]> {
    if (!CATEGORIAS_CON_CODIGO.includes(solicitud.categoria as CategoriaConCodigo)) {
      return [];
    }
    const categoria = solicitud.categoria as CategoriaConCodigo;

    const codigos = await this.generar(manager, categoria, solicitud.cantidad);

    const elementos = manager.getRepository(ElementoEntity);
    for (const codigo of codigos) {
      await elementos.save(
        elementos.create({
          codigo,
          nombre: solicitud.detalles,
          categoria: solicitud.categoria as ElementoEntity['categoria'],
          subcategoria: solicitud.subcategoria,
          cantidad: 1,
          descripcion: solicitud.detalles,
          estado: 'usado',
          ubicacion: solicitud.ubicacion ?? '',
          solicitudId: solicitud.id,
        }),
      );
    }

    solicitud.codigo = codigos.join(', ');
    await manager.getRepository(SolicitudEntity).save(solicitud);
    return codigos;
  }
}
