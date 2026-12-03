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

  // false cuando un administrador deshabilitó la cuenta: no puede ingresar, sus sesiones dejan de servir y no recibe
  // códigos. Se puede volver a habilitar. Las cuentas anteriores a esta función quedan habilitadas.
  @Column({ type: 'boolean', default: true })
  habilitada!: boolean;

  // false mientras la cuenta espera que su dueño verifique el correo: aún no tiene contraseña y no puede ingresar.
  // Las cuentas anteriores a esta verificación quedan como verificadas (valor por defecto).
  @Column({ type: 'boolean', default: true })
  correoVerificado!: boolean;

  // Código de un solo uso enviado al correo: sirve para verificarlo al crear la cuenta y para recuperar la contraseña
  // (nunca se usan a la vez en una misma cuenta). Se guarda con hash, con su vencimiento, los intentos fallidos y
  // cuándo se pidió (para no enviar códigos seguidos). Todo es nulo mientras no haya un código en curso.
  @Column({ type: 'text', nullable: true })
  recuperacionHash!: string | null;

  @Column({ type: 'datetime', nullable: true })
  recuperacionExpira!: Date | null;

  @Column({ type: 'integer', default: 0 })
  recuperacionIntentos!: number;

  @Column({ type: 'datetime', nullable: true })
  recuperacionSolicitadaEn!: Date | null;
}
