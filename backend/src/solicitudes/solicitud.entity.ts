import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

export const TIPOS_SOLICITUD = ['poste', 'transformador', 'gabinete', 'pozo'] as const;
export const DESTINOS_SOLICITUD = ['stock', 'proyecto', 'cliente'] as const;

// Islas de la provincia de Galápagos donde se usa el elemento.
export const ISLAS_SOLICITUD = ['Santa Cruz', 'San Cristóbal', 'Isabela', 'Floreana'] as const;

export type TipoSolicitud = (typeof TIPOS_SOLICITUD)[number];
export type DestinoSolicitud = (typeof DESTINOS_SOLICITUD)[number];
export type IslaSolicitud = (typeof ISLAS_SOLICITUD)[number];

@Entity({ name: 'solicitudes' })
export class SolicitudEntity {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ type: 'varchar', length: 255 })
  solicitante!: string;

  @Column({ type: 'varchar', length: 20 })
  tipoElemento!: TipoSolicitud;

  @Column({ type: 'integer' })
  cantidad!: number;

  @Column({ type: 'varchar', length: 20 })
  destino!: DestinoSolicitud;

  // Código asignado por el departamento de Geomática. Vacío hasta que se asigne.
  @Column({ type: 'varchar', length: 40, nullable: true })
  codigo!: string | null;

  @Column({ type: 'varchar', length: 120, default: '' })
  nombre!: string;

  @Column({ type: 'varchar', length: 30, default: '' })
  isla!: string;

  // Para qué se va a usar el elemento (se muestra como "Destino").
  @Column({ type: 'varchar', length: 200 })
  proyecto!: string;

  @Column({ type: 'varchar', length: 200 })
  ubicacion!: string;

  @Column({ type: 'text', default: '' })
  observaciones!: string;

  // Las solicitudes no tienen flujo de aprobación: el campo queda en 'pendiente' (se conserva por compatibilidad con datos existentes).
  @Column({ type: 'varchar', length: 20, default: 'pendiente' })
  estado!: string;

  @CreateDateColumn()
  creadoEn!: Date;
}
