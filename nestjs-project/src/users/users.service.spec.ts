import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import {
  DataSource,
  EntityManager,
  QueryFailedError,
  Repository,
  SelectQueryBuilder,
  UpdateResult,
} from 'typeorm';
import { ChannelsService } from '../channels/channels.service';
import { Channel } from '../channels/entities/channel.entity';
import { EmailAlreadyExistsException } from '../common/exceptions/domain.exception';
import { User } from './entities/user.entity';
import { UsersService } from './users.service';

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

describe('UsersService (unit)', () => {
  let moduleRef: TestingModule;
  let usersService: UsersService;
  let userRepository: jest.Mocked<
    Pick<
      Repository<User>,
      'create' | 'existsBy' | 'createQueryBuilder' | 'update'
    >
  >;
  let queryBuilder: jest.Mocked<
    Pick<
      SelectQueryBuilder<User>,
      'addSelect' | 'leftJoinAndSelect' | 'where' | 'getOne'
    >
  >;
  let channelsService: jest.Mocked<Pick<ChannelsService, 'createForUser'>>;
  let dataSource: jest.Mocked<Pick<DataSource, 'transaction'>>;
  let txManager: jest.Mocked<Pick<EntityManager, 'save' | 'update'>>;

  beforeAll(async () => {
    queryBuilder = {
      addSelect: jest.fn(),
      leftJoinAndSelect: jest.fn(),
      where: jest.fn(),
      getOne: jest.fn(),
    };
    userRepository = {
      create: jest.fn(),
      existsBy: jest.fn(),
      createQueryBuilder: jest.fn(),
      update: jest.fn(),
    };
    channelsService = {
      createForUser: jest.fn(),
    };
    dataSource = {
      transaction: jest.fn(),
    };
    txManager = {
      save: jest.fn(),
      update: jest.fn(),
    };

    moduleRef = await Test.createTestingModule({
      providers: [
        UsersService,
        {
          provide: getRepositoryToken(User),
          useValue: userRepository,
        },
        {
          provide: ChannelsService,
          useValue: channelsService,
        },
        {
          provide: DataSource,
          useValue: dataSource,
        },
      ],
    }).compile();

    usersService = moduleRef.get(UsersService);
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  beforeEach(() => {
    userRepository.create.mockReset();
    userRepository.existsBy.mockReset();
    userRepository.createQueryBuilder.mockReset();
    userRepository.update.mockReset();
    queryBuilder.addSelect.mockReset();
    queryBuilder.leftJoinAndSelect.mockReset();
    queryBuilder.where.mockReset();
    queryBuilder.getOne.mockReset();
    channelsService.createForUser.mockReset();
    dataSource.transaction.mockReset();
    txManager.save.mockReset();
    txManager.update.mockReset();

    const defaultUpdateResult: UpdateResult = {
      affected: 1,
      raw: [],
      generatedMaps: [],
    };
    userRepository.update.mockResolvedValue(defaultUpdateResult);
    txManager.update.mockResolvedValue(defaultUpdateResult);

    userRepository.createQueryBuilder.mockReturnValue(
      queryBuilder as unknown as SelectQueryBuilder<User>,
    );
    queryBuilder.addSelect.mockReturnThis();
    queryBuilder.leftJoinAndSelect.mockReturnThis();
    queryBuilder.where.mockReturnThis();

    userRepository.create.mockImplementation((entityLike) =>
      Object.assign(new User(), entityLike),
    );
    dataSource.transaction.mockImplementation(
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

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('existsByEmail', () => {
    it('should return true when userRepository.existsBy resolves true', async () => {
      userRepository.existsBy.mockResolvedValueOnce(true);

      const result = await usersService.existsByEmail('alice@example.com');

      expect(result).toBe(true);
      expect(userRepository.existsBy).toHaveBeenCalledWith({
        email: 'alice@example.com',
      });
    });

    it('should return false when userRepository.existsBy resolves false', async () => {
      userRepository.existsBy.mockResolvedValueOnce(false);

      const result = await usersService.existsByEmail('missing@example.com');

      expect(result).toBe(false);
      expect(userRepository.existsBy).toHaveBeenCalledWith({
        email: 'missing@example.com',
      });
    });

    it('should normalize email with trim and lowercase before checking existence', async () => {
      userRepository.existsBy.mockResolvedValueOnce(true);

      const result = await usersService.existsByEmail('  Alice@Example.com  ');

      expect(result).toBe(true);
      expect(userRepository.existsBy).toHaveBeenCalledWith({
        email: 'alice@example.com',
      });
    });
  });

  describe('createUserWithChannel', () => {
    it('should start dataSource.transaction when manager is omitted and delegate channel creation to ChannelsService', async () => {
      const savedUser = Object.assign(new User(), {
        id: 'user-uuid-1',
        email: 'alice@example.com',
        password: 'hashed-password',
      });
      const savedChannel = Object.assign(new Channel(), {
        id: 'channel-uuid-1',
        name: 'alice',
        nickname: 'alice',
        description: null,
        user_id: 'user-uuid-1',
      });

      txManager.save.mockResolvedValueOnce(savedUser);
      channelsService.createForUser.mockResolvedValueOnce(savedChannel);

      const result = await usersService.createUserWithChannel(
        'alice@example.com',
        'hashed-password',
      );

      expect(dataSource.transaction).toHaveBeenCalledTimes(1);
      expect(channelsService.createForUser).toHaveBeenCalledWith(
        'user-uuid-1',
        'alice',
        txManager,
      );
      expect(result).toBe(savedUser);
      expect(result.channel).toBe(savedChannel);
    });

    it('should reuse provided EntityManager without calling dataSource.transaction', async () => {
      const savedUser = Object.assign(new User(), {
        id: 'user-uuid-2',
        email: 'bob@example.com',
        password: 'hashed-password',
      });
      const savedChannel = Object.assign(new Channel(), {
        id: 'channel-uuid-2',
        name: 'bob',
        nickname: 'bob',
        description: null,
        user_id: 'user-uuid-2',
      });

      txManager.save.mockResolvedValueOnce(savedUser);
      channelsService.createForUser.mockResolvedValueOnce(savedChannel);

      const result = await usersService.createUserWithChannel(
        'bob@example.com',
        'hashed-password',
        txManager as unknown as EntityManager,
      );

      expect(dataSource.transaction).not.toHaveBeenCalled();
      expect(channelsService.createForUser).toHaveBeenCalledWith(
        'user-uuid-2',
        'bob',
        txManager,
      );
      expect(result.channel).toBe(savedChannel);
    });

    it('should translate email 23505 QueryFailedError on user save to EmailAlreadyExistsException without calling ChannelsService', async () => {
      txManager.save.mockRejectedValueOnce(
        createUniqueViolationError(
          'Key (email)=(alice@example.com) already exists.',
        ),
      );

      await expect(
        usersService.createUserWithChannel(
          'alice@example.com',
          'hashed-password',
        ),
      ).rejects.toThrow(EmailAlreadyExistsException);

      expect(channelsService.createForUser).not.toHaveBeenCalled();
    });

    it('should rethrow non-email QueryFailedError on user save without converting to EmailAlreadyExistsException', async () => {
      const otherUniqueError = createUniqueViolationError(
        'Key (other_col)=(val) already exists.',
      );
      txManager.save.mockRejectedValueOnce(otherUniqueError);

      await expect(
        usersService.createUserWithChannel(
          'alice@example.com',
          'hashed-password',
        ),
      ).rejects.toBe(otherUniqueError);

      expect(channelsService.createForUser).not.toHaveBeenCalled();
    });

    it('should rethrow generic errors on user save', async () => {
      const genericError = new Error('Connection terminated unexpectedly');
      txManager.save.mockRejectedValueOnce(genericError);

      await expect(
        usersService.createUserWithChannel(
          'alice@example.com',
          'hashed-password',
        ),
      ).rejects.toBe(genericError);

      expect(channelsService.createForUser).not.toHaveBeenCalled();
    });

    it('should propagate errors thrown by ChannelsService.createForUser', async () => {
      const savedUser = Object.assign(new User(), {
        id: 'user-uuid-3',
        email: 'alice@example.com',
        password: 'hashed-password',
      });
      const channelError = new Error('Failed to create channel');

      txManager.save.mockResolvedValueOnce(savedUser);
      channelsService.createForUser.mockRejectedValueOnce(channelError);

      await expect(
        usersService.createUserWithChannel(
          'alice@example.com',
          'hashed-password',
        ),
      ).rejects.toBe(channelError);
    });

    it('should normalize email with trim and lowercase before creating user and extracting emailPrefix', async () => {
      const savedUser = Object.assign(new User(), {
        id: 'user-uuid-4',
        email: 'alice@example.com',
        password: 'hashed-password',
      });
      const savedChannel = Object.assign(new Channel(), {
        id: 'channel-uuid-4',
        name: 'alice',
        nickname: 'alice',
        description: null,
        user_id: 'user-uuid-4',
      });

      txManager.save.mockResolvedValueOnce(savedUser);
      channelsService.createForUser.mockResolvedValueOnce(savedChannel);

      await usersService.createUserWithChannel(
        '  Alice@Example.com  ',
        'hashed-password',
      );

      expect(userRepository.create).toHaveBeenCalledWith({
        email: 'alice@example.com',
        password: 'hashed-password',
      });
      expect(channelsService.createForUser).toHaveBeenCalledWith(
        'user-uuid-4',
        'alice',
        txManager,
      );
    });
  });

  describe('findByEmail', () => {
    it('should normalize email with trim and lowercase when querying user', async () => {
      const foundUser = Object.assign(new User(), {
        id: 'user-uuid-5',
        email: 'alice@example.com',
      });
      queryBuilder.getOne.mockResolvedValueOnce(foundUser);

      const result = await usersService.findByEmail('  Alice@Example.com  ');

      expect(result).toBe(foundUser);
      expect(queryBuilder.where).toHaveBeenCalledWith('user.email = :email', {
        email: 'alice@example.com',
      });
    });
  });

  describe('markEmailConfirmed', () => {
    it('should update user via userRepository when manager is omitted', async () => {
      await usersService.markEmailConfirmed('user-uuid-1');

      expect(userRepository.update).toHaveBeenCalledWith(
        { id: 'user-uuid-1' },
        { is_confirmed: true },
      );
      expect(txManager.update).not.toHaveBeenCalled();
    });

    it('should update user via provided EntityManager when manager is passed', async () => {
      await usersService.markEmailConfirmed(
        'user-uuid-1',
        txManager as unknown as EntityManager,
      );

      expect(txManager.update).toHaveBeenCalledWith(
        User,
        { id: 'user-uuid-1' },
        { is_confirmed: true },
      );
      expect(userRepository.update).not.toHaveBeenCalled();
    });
  });

  describe('updatePassword', () => {
    it('should update password via userRepository when manager is omitted', async () => {
      await usersService.updatePassword('user-uuid-1', 'new-hashed-password');

      expect(userRepository.update).toHaveBeenCalledWith(
        { id: 'user-uuid-1' },
        { password: 'new-hashed-password' },
      );
      expect(txManager.update).not.toHaveBeenCalled();
    });

    it('should update password via provided EntityManager when manager is passed', async () => {
      await usersService.updatePassword(
        'user-uuid-1',
        'new-hashed-password',
        txManager as unknown as EntityManager,
      );

      expect(txManager.update).toHaveBeenCalledWith(
        User,
        { id: 'user-uuid-1' },
        { password: 'new-hashed-password' },
      );
      expect(userRepository.update).not.toHaveBeenCalled();
    });
  });
});
