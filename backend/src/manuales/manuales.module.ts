import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { ManualesController } from './manuales.controller';

@Module({
  imports: [AuthModule],
  controllers: [ManualesController],
})
export class ManualesModule {}
