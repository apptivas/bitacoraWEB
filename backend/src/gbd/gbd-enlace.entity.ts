import { Column, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

// Enlace de descarga de la GBD que el administrador guardó desde el sistema. Hay una sola fila, con id 1. Mientras no
// exista, se usa GBD_ENLACE del .env o el enlace por defecto.
@Entity({ name: 'gbd_enlace' })
export class GbdEnlaceEntity {
  @PrimaryColumn({ type: 'integer' })
  id!: number;

  @Column({ type: 'varchar', length: 2000 })
  enlace!: string;

  // Correo del administrador que hizo el último cambio.
  @Column({ type: 'varchar', length: 255, default: '' })
  actualizadoPor!: string;

  @UpdateDateColumn()
  actualizadoEn!: Date;
}
