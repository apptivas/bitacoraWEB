import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

// Islas de la provincia de Galápagos donde se usa el elemento.
export const ISLAS_SOLICITUD = ['Santa Cruz', 'San Cristóbal', 'Isabela', 'Floreana'] as const;

export type IslaSolicitud = (typeof ISLAS_SOLICITUD)[number];

@Entity({ name: 'solicitudes' })
export class SolicitudEntity {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ type: 'varchar', length: 255 })
  solicitante!: string;

  // Categoría y subcategoría del elemento, con el mismo catálogo que el inventario.
  @Column({ type: 'varchar', length: 40, default: '' })
  categoria!: string;

  @Column({ type: 'varchar', length: 30, nullable: true })
  subcategoria!: string | null;

  @Column({ type: 'integer' })
  cantidad!: number;

  // Dirección de destino, por ejemplo "Barrio Albatros".
  @Column({ type: 'varchar', length: 200 })
  destino!: string;

  // Código asignado por el departamento de Geomática. Vacío hasta que se asigne.
  @Column({ type: 'varchar', length: 40, nullable: true })
  codigo!: string | null;

  // Detalles del elemento que se solicita (descripción libre).
  @Column({ type: 'text', default: '' })
  detalles!: string;

  @Column({ type: 'varchar', length: 30, default: '' })
  isla!: string;

  // Coordenadas geográficas marcadas en el mapa (se llenarán con el mapa). Vacío por ahora.
  @Column({ type: 'varchar', length: 200, nullable: true })
  ubicacion!: string | null;

  @CreateDateColumn()
  creadoEn!: Date;
}
