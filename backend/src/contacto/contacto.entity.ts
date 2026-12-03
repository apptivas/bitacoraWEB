import { Column, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

// Datos de la persona a la que se acude cuando hay problemas con el sistema (pantalla Contacto). Hay una sola fila, con
// id 1, que el administrador puede editar.
@Entity({ name: 'contacto' })
export class ContactoEntity {
  @PrimaryColumn({ type: 'integer' })
  id!: number;

  @Column({ type: 'varchar', length: 150 })
  nombre!: string;

  // Texto que acompaña al nombre, por ejemplo su cargo. Puede quedar vacío.
  @Column({ type: 'varchar', length: 300, default: '' })
  descripcion!: string;

  @Column({ type: 'varchar', length: 255 })
  correo!: string;

  @Column({ type: 'varchar', length: 30 })
  telefono!: string;

  @UpdateDateColumn()
  actualizadoEn!: Date;
}
