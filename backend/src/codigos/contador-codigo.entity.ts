import { Column, Entity, PrimaryColumn } from 'typeorm';

// Siguiente número de secuencia por categoría (poste, transformador, gabinete, pozo).
@Entity({ name: 'contadores_codigo' })
export class ContadorCodigoEntity {
  @PrimaryColumn({ type: 'varchar', length: 40 })
  categoria!: string;

  @Column({ type: 'integer' })
  siguiente!: number;
}
