import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken, TypeOrmModule } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { getTestTypeOrmOptions } from '../../test/create-test-data-source';
import { Channel } from '../channels/entities/channel.entity';
import { User } from './entities/user.entity';
import { UsersModule } from './users.module';
import { UsersService } from './users.service';

describe('UsersModule (integration)', () => {
  let moduleRef: TestingModule;

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [TypeOrmModule.forRoot(getTestTypeOrmOptions()), UsersModule],
    }).compile();
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  it('should compile successfully, export User repository and UsersService, and not expose Channel repository', () => {
    expect(moduleRef).toBeDefined();

    const userRepo = moduleRef.get<Repository<User>>(getRepositoryToken(User));
    const usersService = moduleRef.get(UsersService);

    expect(userRepo).toBeDefined();
    expect(usersService).toBeDefined();
    expect(() =>
      moduleRef
        .select(UsersModule)
        .get<Repository<Channel>>(getRepositoryToken(Channel), {
          strict: true,
        }),
    ).toThrow();
  });
});
