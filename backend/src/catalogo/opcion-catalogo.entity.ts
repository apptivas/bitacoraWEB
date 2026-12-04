import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

// Opción de un grupo (12 m, Madera, Tapa de metal...). El valor se guarda en las solicitudes, por eso es único.
@Entity({ name: 'catalogo_opciones' })
export class OpcionCatalogoEntity {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ type: 'integer' })
  grupoId!: number;

  @Column({ type: 'varchar', length: 40, unique: true })
  valor!: string;

  @Column({ type: 'varchar', length: 80 })
  etiqueta!: string;

  @Column({ type: 'boolean', default: true })
  activa!: boolean;

  @Column({ type: 'integer', default: 0 })
  orden!: number;

  // En un grupo que depende de otro: valores de las opciones de ese grupo a las que aplica esta opción ("15 kVA" aplica a
  // monofásico y a trifásico). Nulo o vacío: aplica a todas.
  @Column({ type: 'simple-json', nullable: true })
  padres!: string[] | null;
}
