import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken, TypeOrmModule } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import {
  clearTestTables,
  getTestTypeOrmOptions,
} from '../../test/create-test-data-source';
import { User } from '../users/entities/user.entity';
import { ChannelsModule } from './channels.module';
import { ChannelsService } from './channels.service';
import { Channel } from './entities/channel.entity';

describe('ChannelsService (integration)', () => {
  let moduleRef: TestingModule;
  let channelsService: ChannelsService;
  let dataSource: DataSource;
  let userRepository: Repository<User>;
  let channelRepository: Repository<Channel>;

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [
        TypeOrmModule.forRoot(getTestTypeOrmOptions([User, Channel])),
        ChannelsModule,
      ],
    }).compile();

    channelsService = moduleRef.get(ChannelsService);
    dataSource = moduleRef.get(DataSource);
    userRepository = dataSource.getRepository(User);
    channelRepository = moduleRef.get(getRepositoryToken(Channel));
  });

  afterAll(async () => {
    if (moduleRef) {
      await moduleRef.close();
    }
  });

  beforeEach(async () => {
    await clearTestTables(dataSource);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('createForUser', () => {
    it('should persist channel with sanitized nickname and null description', async () => {
      const user = await userRepository.save(
        userRepository.create({
          email: 'alice.smith+dev@example.com',
          password: 'hashed-password',
        }),
      );

      const channel = await channelsService.createForUser(
        user.id,
        'Alice.Smith+dev',
      );

      expect(channel.id).toBeDefined();
      expect(channel.nickname).toBe('alicesmithdev');
      expect(channel.name).toBe('alicesmithdev');
      expect(channel.description).toBeNull();
      expect(channel.user_id).toBe(user.id);

      const persisted = await channelRepository.findOneBy({ id: channel.id });
      expect(persisted).not.toBeNull();
      expect(persisted?.nickname).toBe('alicesmithdev');
    });

    it('should resolve pre-existing nickname collision via existsBy pre-check without triggering a second save', async () => {
      const firstUser = await userRepository.save(
        userRepository.create({
          email: 'alice@one.com',
          password: 'hashed-1',
        }),
      );
      const secondUser = await userRepository.save(
        userRepository.create({
          email: 'alice@two.com',
          password: 'hashed-2',
        }),
      );

      await channelsService.createForUser(firstUser.id, 'alice');

      const createSpy = jest.spyOn(channelRepository, 'create');
      const secondChannel = await channelsService.createForUser(
        secondUser.id,
        'alice',
      );

      expect(createSpy).toHaveBeenCalledTimes(1);
      expect(secondChannel.nickname).toMatch(/^alice_[a-z0-9]{3}$/);
      expect(secondChannel.name).toBe(secondChannel.nickname);
      expect(await channelRepository.count()).toBe(2);
    });

    it('should recover from concurrent 23505 nickname violation inside savepoint without aborting outer transaction', async () => {
      const firstUser = await userRepository.save(
        userRepository.create({
          email: 'race1@example.com',
          password: 'hashed-1',
        }),
      );
      const secondUser = await userRepository.save(
        userRepository.create({
          email: 'race2@example.com',
          password: 'hashed-2',
        }),
      );

      await channelsService.createForUser(firstUser.id, 'racer');

      const secondChannel = await dataSource.transaction(async (manager) => {
        const txChannelRepo = manager.getRepository(Channel);
        jest.spyOn(txChannelRepo, 'existsBy').mockResolvedValueOnce(false);

        return channelsService.createForUser(secondUser.id, 'racer', manager);
      });

      expect(secondChannel.nickname).toMatch(/^racer_[a-z0-9]{3}$/);
      expect(await channelRepository.count()).toBe(2);
    });

    it('should roll back outer user transaction when channel creation exhausts max retries', async () => {
      const existingUser = await userRepository.save(
        userRepository.create({
          email: 'taken@example.com',
          password: 'hashed-1',
        }),
      );
      await channelsService.createForUser(existingUser.id, 'taken');

      await expect(
        dataSource.transaction(async (manager) => {
          const newUser = await manager.save(
            User,
            userRepository.create({
              email: 'rollback@example.com',
              password: 'hashed-2',
            }),
          );
          const txChannelRepo = manager.getRepository(Channel);
          jest.spyOn(txChannelRepo, 'existsBy').mockResolvedValue(true);

          await channelsService.createForUser(newUser.id, 'taken', manager);
        }),
      ).rejects.toThrow('Failed to create channel after maximum retries');

      expect(
        await userRepository.findOneBy({ email: 'rollback@example.com' }),
      ).toBeNull();
      expect(await channelRepository.count()).toBe(1);
    });
  });
});
