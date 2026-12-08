import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { ManualesController } from './manuales.controller.js';

@Module({
  imports: [AuthModule],
  controllers: [ManualesController],
})
export class ManualesModule {}
