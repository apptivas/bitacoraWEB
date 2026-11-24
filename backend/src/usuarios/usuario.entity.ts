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
}
