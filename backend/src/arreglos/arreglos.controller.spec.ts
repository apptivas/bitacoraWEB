import { Test, TestingModule } from '@nestjs/testing';
import { ArreglosController } from './arreglos.controller.js';
import { ArreglosService } from './arreglos.service.js';

describe('ArreglosController', () => {
  let controller: ArreglosController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [ArreglosController],
      providers: [{ provide: ArreglosService, useValue: {} }],
    }).compile();

    controller = module.get<ArreglosController>(ArreglosController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
