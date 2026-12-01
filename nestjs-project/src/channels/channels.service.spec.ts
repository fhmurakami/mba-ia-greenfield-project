import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { EntityManager, QueryFailedError } from 'typeorm';
import { ChannelsService } from './channels.service';
import { Channel } from './entities/channel.entity';

interface PostgresDriverError extends Error {
  code: string;
  detail: string;
}

function createUniqueViolationError(
  detail: string,
): QueryFailedError<PostgresDriverError> {
  const driverError: PostgresDriverError = Object.assign(
    new Error('duplicate key value violates unique constraint'),
    { code: '23505', detail },
  );
  return new QueryFailedError('INSERT', undefined, driverError);
}

describe('ChannelsService (unit)', () => {
  let moduleRef: TestingModule;
  let channelsService: ChannelsService;
  let channelRepository: {
    create: jest.Mock;
    existsBy: jest.Mock;
    manager: { transaction: jest.Mock };
  };
  let txManager: {
    getRepository: jest.Mock;
    transaction: jest.Mock;
  };
  let externalChannelRepo: {
    existsBy: jest.Mock;
  };
  let subManager: {
    save: jest.Mock;
  };

  beforeAll(async () => {
    externalChannelRepo = {
      existsBy: jest.fn(),
    };
    subManager = {
      save: jest.fn(),
    };
    txManager = {
      getRepository: jest.fn(),
      transaction: jest.fn(),
    };
    channelRepository = {
      create: jest.fn(),
      existsBy: jest.fn(),
      manager: {
        transaction: jest.fn(),
      },
    };

    moduleRef = await Test.createTestingModule({
      providers: [
        ChannelsService,
        {
          provide: getRepositoryToken(Channel),
          useValue: channelRepository,
        },
      ],
    }).compile();

    channelsService = moduleRef.get(ChannelsService);
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  beforeEach(() => {
    channelRepository.create.mockReset();
    channelRepository.existsBy.mockReset();
    channelRepository.manager.transaction.mockReset();
    txManager.getRepository.mockReset();
    txManager.transaction.mockReset();
    externalChannelRepo.existsBy.mockReset();
    subManager.save.mockReset();

    channelRepository.create.mockImplementation(
      (entityLike: Partial<Channel>) =>
        Object.assign(new Channel(), entityLike),
    );
    txManager.getRepository.mockReturnValue(externalChannelRepo);

    const runNested = (
      isolationOrCb:
        string | ((entityManager: EntityManager) => Promise<unknown>),
      maybeCb?: (entityManager: EntityManager) => Promise<unknown>,
    ) => {
      const cb = typeof isolationOrCb === 'function' ? isolationOrCb : maybeCb;
      if (!cb) {
        throw new Error('Expected transaction callback');
      }
      return cb(subManager as unknown as EntityManager);
    };

    txManager.transaction.mockImplementation(runNested);
    channelRepository.manager.transaction.mockImplementation(
      (
        isolationOrCb:
          string | ((entityManager: EntityManager) => Promise<unknown>),
        maybeCb?: (entityManager: EntityManager) => Promise<unknown>,
      ) => {
        const cb =
          typeof isolationOrCb === 'function' ? isolationOrCb : maybeCb;
        if (!cb) {
          throw new Error('Expected transaction callback');
        }
        return cb(txManager as unknown as EntityManager);
      },
    );
  });

  describe('createForUser', () => {
    it('should pre-check nickname availability and persist sanitized channel when available', async () => {
      const savedChannel = Object.assign(new Channel(), {
        id: 'channel-uuid-1',
        name: 'alicesmith',
        nickname: 'alicesmith',
        description: null,
        user_id: 'user-uuid-1',
      });

      channelRepository.existsBy.mockResolvedValueOnce(false);
      subManager.save.mockResolvedValueOnce(savedChannel);

      const result = await channelsService.createForUser(
        'user-uuid-1',
        'Alice.Smith+dev',
      );

      expect(channelRepository.manager.transaction).toHaveBeenCalledTimes(1);
      expect(channelRepository.existsBy).toHaveBeenCalledTimes(1);
      expect(channelRepository.existsBy).toHaveBeenCalledWith({
        nickname: 'alicesmithdev',
      });
      expect(subManager.save).toHaveBeenCalledTimes(1);
      expect(result).toBe(savedChannel);
    });

    it('should append random suffix before saving when base nickname already exists', async () => {
      channelRepository.existsBy
        .mockResolvedValueOnce(true)
        .mockResolvedValueOnce(false);
      subManager.save.mockImplementationOnce((_entity, channel: Channel) =>
        Promise.resolve(channel),
      );

      const result = await channelsService.createForUser(
        'user-uuid-2',
        'alice',
      );

      expect(channelRepository.existsBy).toHaveBeenCalledTimes(2);
      expect(channelRepository.existsBy).toHaveBeenNthCalledWith(1, {
        nickname: 'alice',
      });
      expect(channelRepository.existsBy).toHaveBeenNthCalledWith(2, {
        nickname: expect.stringMatching(/^alice_[a-z0-9]{3}$/) as string,
      });
      expect(subManager.save).toHaveBeenCalledTimes(1);
      expect(result.nickname).toMatch(/^alice_[a-z0-9]{3}$/);
      expect(result.name).toBe(result.nickname);
    });

    it('should retry inside savepoint when concurrent insert triggers nickname 23505', async () => {
      channelRepository.existsBy
        .mockResolvedValueOnce(false)
        .mockResolvedValueOnce(false);
      subManager.save
        .mockRejectedValueOnce(
          createUniqueViolationError('Key (nickname)=(alice) already exists.'),
        )
        .mockImplementationOnce((_entity, channel: Channel) =>
          Promise.resolve(channel),
        );

      const result = await channelsService.createForUser(
        'user-uuid-3',
        'alice',
      );

      expect(txManager.transaction).toHaveBeenCalledTimes(2);
      expect(subManager.save).toHaveBeenCalledTimes(2);
      expect(result.nickname).toMatch(/^alice_[a-z0-9]{3}$/);
    });

    it('should use provided EntityManager repository and transaction without opening a root transaction', async () => {
      externalChannelRepo.existsBy.mockResolvedValueOnce(false);
      subManager.save.mockImplementationOnce((_entity, channel: Channel) =>
        Promise.resolve(channel),
      );

      const result = await channelsService.createForUser(
        'user-uuid-4',
        'bob',
        txManager as unknown as EntityManager,
      );

      expect(channelRepository.manager.transaction).not.toHaveBeenCalled();
      expect(channelRepository.existsBy).not.toHaveBeenCalled();
      expect(txManager.getRepository).toHaveBeenCalledWith(Channel);
      expect(externalChannelRepo.existsBy).toHaveBeenCalledWith({
        nickname: 'bob',
      });
      expect(result.nickname).toBe('bob');
    });

    it('should rethrow non-nickname database errors immediately without retrying', async () => {
      const userIdViolation = createUniqueViolationError(
        'Key (user_id)=(user-uuid-5) already exists.',
      );
      channelRepository.existsBy.mockResolvedValueOnce(false);
      subManager.save.mockRejectedValueOnce(userIdViolation);

      await expect(
        channelsService.createForUser('user-uuid-5', 'charlie'),
      ).rejects.toBe(userIdViolation);

      expect(txManager.transaction).toHaveBeenCalledTimes(1);
      expect(subManager.save).toHaveBeenCalledTimes(1);
    });

    it('should throw after exhausting maximum retries when pre-check always finds a collision', async () => {
      channelRepository.existsBy.mockResolvedValue(true);

      await expect(
        channelsService.createForUser('user-uuid-6', 'alice'),
      ).rejects.toThrow('Failed to create channel after maximum retries');

      expect(channelRepository.existsBy).toHaveBeenCalledTimes(6);
      expect(subManager.save).not.toHaveBeenCalled();
    });

    it('should throw after exhausting maximum retries when concurrent 23505 repeats on every attempt', async () => {
      const uniqueError = createUniqueViolationError(
        'Key (nickname)=(alice) already exists.',
      );
      channelRepository.existsBy.mockResolvedValue(false);
      subManager.save.mockRejectedValue(uniqueError);

      await expect(
        channelsService.createForUser('user-uuid-7', 'alice'),
      ).rejects.toThrow('Failed to create channel after maximum retries');

      expect(subManager.save).toHaveBeenCalledTimes(6);
    });
  });
});
