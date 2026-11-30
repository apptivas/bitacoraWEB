import { Column, Entity, PrimaryColumn } from 'typeorm';

// Icono propio que el administrador asigna a un tipo de elemento de una capa.
// valor es el subtipo o alimentador ('*' = el icono general de la capa).
@Entity({ name: 'mapa_simbologia_personal' })
export class SimbologiaPersonalEntity {
  @PrimaryColumn({ type: 'integer' })
  capa!: number;

  @PrimaryColumn({ type: 'varchar', length: 60 })
  valor!: string;

  // Imagen en formato data URL (PNG, JPEG o GIF).
  @Column({ type: 'text' })
  imagen!: string;

  @Column({ type: 'integer', default: 16 })
  ancho!: number;

  @Column({ type: 'integer', default: 16 })
  alto!: number;
}
