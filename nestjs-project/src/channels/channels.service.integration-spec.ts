import { Test, TestingModule } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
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
    channelRepository = dataSource.getRepository(Channel);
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

  describe('createChannel', () => {
    it('should persist channel with sanitized nickname and null description', async () => {
      const user = await userRepository.save(
        userRepository.create({
          email: 'alice.smith+dev@example.com',
          password: 'hashed-password',
        }),
      );

      const channel = await channelsService.createChannel(
        user.id,
        'Alice.Smith+dev@example.com',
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

      await channelsService.createChannel(firstUser.id, 'alice@one.com');

      const saveSpy = jest.spyOn(Repository.prototype, 'save');
      const secondChannel = await channelsService.createChannel(
        secondUser.id,
        'alice@two.com',
      );

      expect(saveSpy).toHaveBeenCalledTimes(1);
      expect(secondChannel.nickname).toMatch(/^alice_[a-z0-9]{3}$/);
      expect(secondChannel.name).toBe(secondChannel.nickname);
      expect(await channelRepository.count()).toBe(2);
    });

    it('should recover from concurrent 23505 nickname violation inside savepoint without aborting transaction', async () => {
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

      await channelsService.createChannel(firstUser.id, 'racer@one.com');

      jest.spyOn(Repository.prototype, 'existsBy').mockResolvedValueOnce(false);
      const secondChannel = await channelsService.createChannel(
        secondUser.id,
        'racer@two.com',
      );

      expect(secondChannel.nickname).toMatch(/^racer_[a-z0-9]{3}$/);
      expect(await channelRepository.count()).toBe(2);
    });

    it('should roll back channel transaction when max retries are exhausted', async () => {
      const existingUser = await userRepository.save(
        userRepository.create({
          email: 'taken@example.com',
          password: 'hashed-1',
        }),
      );
      const secondUser = await userRepository.save(
        userRepository.create({
          email: 'taken2@example.com',
          password: 'hashed-2',
        }),
      );
      await channelsService.createChannel(existingUser.id, 'taken@one.com');

      jest.spyOn(Repository.prototype, 'existsBy').mockResolvedValue(true);

      await expect(
        channelsService.createChannel(secondUser.id, 'taken@two.com'),
      ).rejects.toThrow('Failed to create channel after maximum retries');

      expect(await channelRepository.count()).toBe(1);
    });
  });
});
