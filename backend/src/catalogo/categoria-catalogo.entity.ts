import { Column, Entity, PrimaryColumn } from 'typeorm';

// Categoría del catálogo (poste, pozo...). Su numeración define los códigos que recibe.
// Al desactivarla deja de ofrecerse, pero las solicitudes existentes la conservan.
@Entity({ name: 'catalogo_categorias' })
export class CategoriaCatalogoEntity {
  @PrimaryColumn({ type: 'varchar', length: 40 })
  clave!: string;

  @Column({ type: 'varchar', length: 80 })
  etiqueta!: string;

  // Texto antes del número, por ejemplo "EEPG". Vacío para postes.
  @Column({ type: 'varchar', length: 10, default: '' })
  prefijo!: string;

  @Column({ type: 'integer' })
  digitos!: number;

  // Primer número a asignar si la categoría aún no tiene contador.
  @Column({ type: 'integer' })
  inicio!: number;

  @Column({ type: 'boolean', default: true })
  activa!: boolean;

  @Column({ type: 'integer', default: 0 })
  orden!: number;
}
