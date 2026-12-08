import type { Vertice } from '../mapa/poligono.js';
import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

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

  @Column({ type: 'varchar', length: 120, nullable: true })
  subcategoria!: string | null;

  @Column({ type: 'integer' })
  cantidad!: number;

  // Código asignado por el departamento de Geomática. Vacío hasta que se asigne.
  @Column({ type: 'varchar', length: 40, nullable: true })
  codigo!: string | null;

  // Motivo por el que se solicitan los materiales (texto libre). Se guarda en esta columna por compatibilidad con los datos existentes.
  @Column({ type: 'text', default: '' })
  detalles!: string;

  // Nombre del proyecto para el que se piden los materiales, y nombre de la persona que solicita
  // (distinto del correo de su cuenta). Las solicitudes anteriores los tienen vacíos.
  @Column({ type: 'varchar', length: 150, default: '' })
  proyecto!: string;

  @Column({ type: 'varchar', length: 150, default: '' })
  nombreSolicitante!: string;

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
