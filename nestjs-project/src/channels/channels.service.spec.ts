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
    manager: { transaction: jest.Mock };
  };
  let txManager: {
    getRepository: jest.Mock;
    transaction: jest.Mock;
  };
  let txChannelRepo: {
    existsBy: jest.Mock;
  };
  let subManager: {
    getRepository: jest.Mock;
  };
  let subChannelRepo: {
    create: jest.Mock;
    save: jest.Mock;
  };

  beforeAll(async () => {
    txChannelRepo = {
      existsBy: jest.fn(),
    };
    subChannelRepo = {
      create: jest.fn(),
      save: jest.fn(),
    };
    subManager = {
      getRepository: jest.fn(),
    };
    txManager = {
      getRepository: jest.fn(),
      transaction: jest.fn(),
    };
    channelRepository = {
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
    channelRepository.manager.transaction.mockReset();
    txManager.getRepository.mockReset();
    txManager.transaction.mockReset();
    txChannelRepo.existsBy.mockReset();
    subManager.getRepository.mockReset();
    subChannelRepo.create.mockReset();
    subChannelRepo.save.mockReset();

    subChannelRepo.create.mockImplementation((entityLike: Partial<Channel>) =>
      Object.assign(new Channel(), entityLike),
    );
    txManager.getRepository.mockReturnValue(txChannelRepo);
    subManager.getRepository.mockReturnValue(subChannelRepo);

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

  describe('createChannel', () => {
    it('should pre-check nickname availability and persist sanitized channel when available', async () => {
      const savedChannel = Object.assign(new Channel(), {
        id: 'channel-uuid-1',
        name: 'alicesmithdev',
        nickname: 'alicesmithdev',
        description: null,
        user_id: 'user-uuid-1',
      });

      txChannelRepo.existsBy.mockResolvedValueOnce(false);
      subChannelRepo.save.mockResolvedValueOnce(savedChannel);

      const result = await channelsService.createChannel(
        'user-uuid-1',
        'Alice.Smith+dev@example.com',
      );

      expect(channelRepository.manager.transaction).toHaveBeenCalledTimes(1);
      expect(txManager.getRepository).toHaveBeenCalledWith(Channel);
      expect(txChannelRepo.existsBy).toHaveBeenCalledTimes(1);
      expect(txChannelRepo.existsBy).toHaveBeenCalledWith({
        nickname: 'alicesmithdev',
      });
      expect(subManager.getRepository).toHaveBeenCalledWith(Channel);
      expect(subChannelRepo.save).toHaveBeenCalledTimes(1);
      expect(result).toBe(savedChannel);
    });

    it('should append random suffix before saving when base nickname already exists', async () => {
      txChannelRepo.existsBy
        .mockResolvedValueOnce(true)
        .mockResolvedValueOnce(false);
      subChannelRepo.save.mockImplementationOnce((channel: Channel) =>
        Promise.resolve(channel),
      );

      const result = await channelsService.createChannel(
        'user-uuid-2',
        'alice@example.com',
      );

      expect(txChannelRepo.existsBy).toHaveBeenCalledTimes(2);
      expect(txChannelRepo.existsBy).toHaveBeenNthCalledWith(1, {
        nickname: 'alice',
      });
      expect(txChannelRepo.existsBy).toHaveBeenNthCalledWith(2, {
        nickname: expect.stringMatching(/^alice_[a-z0-9]{3}$/) as string,
      });
      expect(subChannelRepo.save).toHaveBeenCalledTimes(1);
      expect(result.nickname).toMatch(/^alice_[a-z0-9]{3}$/);
      expect(result.name).toBe(result.nickname);
    });

    it('should retry inside savepoint when concurrent insert triggers nickname 23505', async () => {
      txChannelRepo.existsBy
        .mockResolvedValueOnce(false)
        .mockResolvedValueOnce(false);
      subChannelRepo.save
        .mockRejectedValueOnce(
          createUniqueViolationError('Key (nickname)=(alice) already exists.'),
        )
        .mockImplementationOnce((channel: Channel) => Promise.resolve(channel));

      const result = await channelsService.createChannel(
        'user-uuid-3',
        'alice@example.com',
      );

      expect(txManager.transaction).toHaveBeenCalledTimes(2);
      expect(subChannelRepo.save).toHaveBeenCalledTimes(2);
      expect(result.nickname).toMatch(/^alice_[a-z0-9]{3}$/);
    });

    it('should rethrow non-nickname database errors immediately without retrying', async () => {
      const userIdViolation = createUniqueViolationError(
        'Key (user_id)=(user-uuid-5) already exists.',
      );
      txChannelRepo.existsBy.mockResolvedValueOnce(false);
      subChannelRepo.save.mockRejectedValueOnce(userIdViolation);

      await expect(
        channelsService.createChannel('user-uuid-5', 'charlie@example.com'),
      ).rejects.toBe(userIdViolation);

      expect(txManager.transaction).toHaveBeenCalledTimes(1);
      expect(subChannelRepo.save).toHaveBeenCalledTimes(1);
    });

    it('should throw after exhausting maximum retries when pre-check always finds a collision', async () => {
      txChannelRepo.existsBy.mockResolvedValue(true);

      await expect(
        channelsService.createChannel('user-uuid-6', 'alice@example.com'),
      ).rejects.toThrow('Failed to create channel after maximum retries');

      expect(txChannelRepo.existsBy).toHaveBeenCalledTimes(6);
      expect(subChannelRepo.save).not.toHaveBeenCalled();
    });

    it('should throw after exhausting maximum retries when concurrent 23505 repeats on every attempt', async () => {
      const uniqueError = createUniqueViolationError(
        'Key (nickname)=(alice) already exists.',
      );
      txChannelRepo.existsBy.mockResolvedValue(false);
      subChannelRepo.save.mockRejectedValue(uniqueError);

      await expect(
        channelsService.createChannel('user-uuid-7', 'alice@example.com'),
      ).rejects.toThrow('Failed to create channel after maximum retries');

      expect(subChannelRepo.save).toHaveBeenCalledTimes(6);
    });
  });
});
