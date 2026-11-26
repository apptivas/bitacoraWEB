import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

export const TIPOS_SOLICITUD = ['poste', 'transformador', 'gabinete', 'pozo'] as const;
// Islas de la provincia de Galápagos donde se usa el elemento.
export const ISLAS_SOLICITUD = ['Santa Cruz', 'San Cristóbal', 'Isabela', 'Floreana'] as const;

export type TipoSolicitud = (typeof TIPOS_SOLICITUD)[number];
export type IslaSolicitud = (typeof ISLAS_SOLICITUD)[number];

@Entity({ name: 'solicitudes' })
export class SolicitudEntity {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ type: 'varchar', length: 255 })
  solicitante!: string;

  @Column({ type: 'varchar', length: 20 })
  tipoElemento!: TipoSolicitud;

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

  @Column({ type: 'varchar', length: 120, default: '' })
  nombre!: string;

  @Column({ type: 'varchar', length: 30, default: '' })
  isla!: string;

  // Coordenadas geográficas marcadas en el mapa (se llenarán con el mapa). Vacío por ahora.
  @Column({ type: 'varchar', length: 200, nullable: true })
  ubicacion!: string | null;

  @CreateDateColumn()
  creadoEn!: Date;
}
