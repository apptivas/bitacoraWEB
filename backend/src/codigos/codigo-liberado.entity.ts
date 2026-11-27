import { Column, Entity, PrimaryColumn } from 'typeorm';

// Números de secuencia de solicitudes eliminadas. Vuelven a asignarse, de menor a mayor,
// antes de continuar con el contador.
@Entity({ name: 'codigos_liberados' })
export class CodigoLiberadoEntity {
  @PrimaryColumn({ type: 'varchar', length: 40 })
  categoria!: string;

  @PrimaryColumn({ type: 'integer' })
  numero!: number;

  @Column({ type: 'datetime', default: () => 'CURRENT_TIMESTAMP' })
  liberadoEn!: Date;
}
