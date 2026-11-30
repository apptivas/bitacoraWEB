import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

// Grupo dentro de una categoría (Altura, Material, Fases...). Si tiene opciones activas, es obligatorio al solicitar.
@Entity({ name: 'catalogo_grupos' })
export class GrupoCatalogoEntity {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ type: 'varchar', length: 40 })
  categoria!: string;

  @Column({ type: 'varchar', length: 40 })
  clave!: string;

  @Column({ type: 'varchar', length: 80 })
  etiqueta!: string;

  @Column({ type: 'boolean', default: true })
  activo!: boolean;

  @Column({ type: 'integer', default: 0 })
  orden!: number;
}
