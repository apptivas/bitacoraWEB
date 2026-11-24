import { Test, TestingModule } from '@nestjs/testing';
import { ArreglosController } from './arreglos.controller';

describe('ArreglosController', () => {
  let controller: ArreglosController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [ArreglosController],
    }).compile();

    controller = module.get<ArreglosController>(ArreglosController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
