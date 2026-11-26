import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

export const CATEGORIAS_ELEMENTO = [
  'poste',
  'pozo',
  'transformador',
  'gabinete',
  'caja de revision',
  'cable',
  'otro',
] as const;

export const ESTADOS_ELEMENTO = ['disponible', 'en uso', 'en mantenimiento', 'retirado'] as const;

// Subcategorías por categoría. Las categorías que no aparecen aquí no tienen subcategorías.
export const SUBCATEGORIAS_ELEMENTO: Readonly<Record<string, readonly string[]>> = {
  poste: ['hormigon', 'plastico'],
  transformador: ['monofasico', 'trifasico'],
};

export const TODAS_LAS_SUBCATEGORIAS: readonly string[] = Object.values(SUBCATEGORIAS_ELEMENTO).flat();

export type CategoriaElemento = (typeof CATEGORIAS_ELEMENTO)[number];
export type EstadoElemento = (typeof ESTADOS_ELEMENTO)[number];

@Entity({ name: 'elementos' })
export class ElementoEntity {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ type: 'varchar', length: 40, unique: true })
  codigo!: string;

  @Column({ type: 'varchar', length: 120 })
  nombre!: string;

  @Column({ type: 'varchar', length: 40 })
  categoria!: CategoriaElemento;

  @Column({ type: 'varchar', length: 30, nullable: true })
  subcategoria!: string | null;

  @Column({ type: 'integer', default: 1 })
  cantidad!: number;

  @Column({ type: 'text', default: '' })
  descripcion!: string;

  @Column({ type: 'varchar', length: 30, default: 'disponible' })
  estado!: EstadoElemento;

  @Column({ type: 'text', default: '' })
  motivoUso!: string;

  @Column({ type: 'varchar', length: 200, default: '' })
  ubicacion!: string;

  @CreateDateColumn()
  creadoEn!: Date;
}
