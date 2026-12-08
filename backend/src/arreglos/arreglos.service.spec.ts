import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ArregloEntity } from './arreglo.entity.js';
import { ArreglosService } from './arreglos.service.js';

describe('ArreglosService', () => {
  let service: ArreglosService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ArreglosService,
        {
          provide: getRepositoryToken(ArregloEntity),
          useValue: {},
        },
      ],
    }).compile();

    service = module.get<ArreglosService>(ArreglosService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
