import { ConflictException, Injectable } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { SolicitudEntity } from '../solicitudes/solicitud.entity';
import { CodigoLiberadoEntity } from './codigo-liberado.entity';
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
  // Reserva `cantidad` números de la categoría. Primero usa los números liberados por solicitudes
  // eliminadas (de menor a mayor); si no alcanzan, continúa con el contador.
  // Se ejecuta dentro de la transacción del llamador.
  async generar(
    manager: EntityManager,
    categoria: CategoriaConCodigo,
    cantidad: number,
  ): Promise<string[]> {
    const liberados = manager.getRepository(CodigoLiberadoEntity);
    const reutilizables = await liberados.find({
      where: { categoria },
      order: { numero: 'ASC' },
      take: cantidad,
    });
    const numeros: number[] = reutilizables.map((r) => r.numero);
    if (reutilizables.length > 0) {
      await liberados.remove(reutilizables);
    }

    const faltan = cantidad - numeros.length;
    if (faltan > 0) {
      const contadores = manager.getRepository(ContadorCodigoEntity);
      let contador = await contadores.findOneBy({ categoria });
      if (!contador) {
        contador = contadores.create({ categoria, siguiente: INICIO_SECUENCIA[categoria] });
      }

      const inicio = contador.siguiente;
      const fin = inicio + faltan;
      if (fin - 1 > LIMITE[categoria]) {
        throw new ConflictException(`No quedan códigos disponibles para ${categoria}.`);
      }

      contador.siguiente = fin;
      await contadores.save(contador);
      for (let n = inicio; n < fin; n++) numeros.push(n);
    }

    return numeros.map((n) => formatearCodigo(categoria, n));
  }

  // Libera los códigos de una solicitud eliminada: sus números vuelven a estar disponibles
  // y quedan registrados para la próxima asignación de esa categoría.
  async liberar(manager: EntityManager, categoria: string, codigos: string | null): Promise<void> {
    if (!CATEGORIAS_CON_CODIGO.includes(categoria as CategoriaConCodigo) || !codigos) return;
    const numeros = codigos
      .split(',')
      .map((c) => parseInt(c.replace(/\D/g, ''), 10))
      .filter((n) => !Number.isNaN(n));
    if (numeros.length === 0) return;

    const liberados = manager.getRepository(CodigoLiberadoEntity);
    await liberados.save(numeros.map((numero) => liberados.create({ categoria, numero })));
  }

  // Genera los códigos de una solicitud y los guarda en ella. No revisa existencias ni descuenta
  // de la bodega. Devuelve [] si la categoría no lleva código.
  async asignarParaSolicitud(manager: EntityManager, solicitud: SolicitudEntity): Promise<string[]> {
    if (!CATEGORIAS_CON_CODIGO.includes(solicitud.categoria as CategoriaConCodigo)) {
      return [];
    }
    const categoria = solicitud.categoria as CategoriaConCodigo;

    const codigos = await this.generar(manager, categoria, solicitud.cantidad);
    solicitud.codigo = codigos.join(', ');
    await manager.getRepository(SolicitudEntity).save(solicitud);
    return codigos;
  }
}
