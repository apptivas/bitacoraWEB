import { ConflictException, Injectable } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { CatalogoService } from '../catalogo/catalogo.service.js';
import { formatearCodigo, limiteCodigo } from '../catalogo/catalogo-reglas.js';
import { SolicitudEntity } from '../solicitudes/solicitud.entity.js';
import { CodigoLiberadoEntity } from './codigo-liberado.entity.js';
import { ContadorCodigoEntity } from './contador-codigo.entity.js';

@Injectable()
export class CodigosService {
  constructor(private readonly catalogo: CatalogoService) {}

  // Reserva `cantidad` números de la categoría. Primero usa los números liberados por solicitudes
  // eliminadas (de menor a mayor); si no alcanzan, continúa con el contador.
  // Se ejecuta dentro de la transacción del llamador.
  async generar(manager: EntityManager, categoria: string, cantidad: number): Promise<string[]> {
    const numeracion = await this.catalogo.numeracion(categoria);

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
        contador = contadores.create({ categoria, siguiente: numeracion.inicio });
      }

      const inicio = contador.siguiente;
      const fin = inicio + faltan;
      if (fin - 1 > limiteCodigo(numeracion)) {
        throw new ConflictException(`No quedan códigos disponibles para esta categoría.`);
      }

      contador.siguiente = fin;
      await contadores.save(contador);
      for (let n = inicio; n < fin; n++) numeros.push(n);
    }

    return numeros.map((n) => formatearCodigo(numeracion, n));
  }

  // Libera los códigos de una solicitud eliminada: sus números vuelven a estar disponibles
  // y quedan registrados para la próxima asignación de esa categoría.
  async liberar(manager: EntityManager, categoria: string, codigos: string | null): Promise<void> {
    if (!codigos) return;
    const numeros = codigos
      .split(',')
      .map((c) => parseInt(c.replace(/\D/g, ''), 10))
      .filter((n) => !Number.isNaN(n));
    if (numeros.length === 0) return;

    const liberados = manager.getRepository(CodigoLiberadoEntity);
    await liberados.save(numeros.map((numero) => liberados.create({ categoria, numero })));
  }

  // Genera los códigos de una solicitud y los guarda en ella. No revisa existencias.
  async asignarParaSolicitud(manager: EntityManager, solicitud: SolicitudEntity): Promise<string[]> {
    const codigos = await this.generar(manager, solicitud.categoria, solicitud.cantidad);
    solicitud.codigo = codigos.join(', ');
    await manager.getRepository(SolicitudEntity).save(solicitud);
    return codigos;
  }
}
