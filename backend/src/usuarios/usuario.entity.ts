import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

export type RolUsuario = 'usuario' | 'admin';

@Entity({ name: 'usuarios' })
export class UsuarioEntity {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ type: 'varchar', length: 255, unique: true })
  correo!: string;

  @Column({ type: 'text' })
  claveHash!: string;

  @Column({ type: 'varchar', length: 20, default: 'usuario' })
  rol!: RolUsuario;

  @CreateDateColumn()
  creadoEn!: Date;

  // Recuperación de contraseña: el código de un solo uso se guarda con hash, con su vencimiento, los intentos fallidos
  // y cuándo se pidió (para no enviar códigos seguidos). Todo es nulo mientras no haya una recuperación en curso.
  @Column({ type: 'text', nullable: true })
  recuperacionHash!: string | null;

  @Column({ type: 'datetime', nullable: true })
  recuperacionExpira!: Date | null;

  @Column({ type: 'integer', default: 0 })
  recuperacionIntentos!: number;

  @Column({ type: 'datetime', nullable: true })
  recuperacionSolicitadaEn!: Date | null;
}
