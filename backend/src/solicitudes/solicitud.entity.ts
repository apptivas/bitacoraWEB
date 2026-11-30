import type { Vertice } from '../mapa/poligono';
import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

// Islas de la provincia de Galápagos donde se usa el elemento.
export const ISLAS_SOLICITUD = ['Santa Cruz', 'San Cristóbal', 'Isabela', 'Floreana'] as const;

export type IslaSolicitud = (typeof ISLAS_SOLICITUD)[number];

@Entity({ name: 'solicitudes' })
export class SolicitudEntity {
  @PrimaryGeneratedColumn()
  id!: number;

  // Número visible de la solicitud, por ejemplo "SOL-0001". Se asigna al registrarla.
  @Column({ type: 'varchar', length: 20, nullable: true })
  numero!: string | null;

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

  // Motivo por el que se solicitan los materiales (texto libre). Se guarda en esta columna por compatibilidad con los datos existentes.
  @Column({ type: 'text', default: '' })
  detalles!: string;

  @Column({ type: 'varchar', length: 30, default: '' })
  isla!: string;

  // Polígono marcado en el mapa: lista de vértices [latitud, longitud]. Se guarda como JSON; null si no se marcó.
  @Column({
    type: 'text',
    nullable: true,
    transformer: {
      to: (valor: Vertice[] | null) => (valor ? JSON.stringify(valor) : null),
      from: (texto: string | null) => (texto ? (JSON.parse(texto) as Vertice[]) : null),
    },
  })
  poligono!: Vertice[] | null;

  @CreateDateColumn()
  creadoEn!: Date;
}
