
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
} from 'typeorm';

@Entity({ name: 'arreglos' })
export class ArregloEntity {

  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ type: 'text' })
  valores!: string;
}
