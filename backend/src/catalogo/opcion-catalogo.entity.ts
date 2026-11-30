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
}
