import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

export const CATEGORIAS_ELEMENTO = [
  'poste',
  'pozo',
  'transformador',
  'gabinete',
  'otro',
] as const;

export const ESTADOS_ELEMENTO = ['disponible', 'usado'] as const;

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

  // Código asignado por Geomática. Vacío cuando el elemento se ingresa sin código todavía.
  @Column({ type: 'varchar', length: 40, unique: true, nullable: true })
  codigo!: string | null;

  @Column({ type: 'varchar', length: 120 })
  nombre!: string;

  @Column({ type: 'varchar', length: 40 })
  categoria!: CategoriaElemento;

  @Column({ type: 'varchar', length: 30, nullable: true })
  subcategoria!: string | null;

  // Solicitud que originó el elemento (si se generó con código por una solicitud).
  @Column({ type: 'integer', nullable: true })
  solicitudId!: number | null;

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
