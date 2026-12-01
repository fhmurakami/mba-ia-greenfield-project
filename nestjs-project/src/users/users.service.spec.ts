import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import {
  DeleteResult,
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
      | 'create'
      | 'save'
      | 'delete'
      | 'existsBy'
      | 'createQueryBuilder'
      | 'update'
    >
  >;
  let queryBuilder: jest.Mocked<
    Pick<
      SelectQueryBuilder<User>,
      'addSelect' | 'leftJoinAndSelect' | 'where' | 'getOne'
    >
  >;
  let channelsService: jest.Mocked<Pick<ChannelsService, 'createChannel'>>;
  let txManager: jest.Mocked<Pick<EntityManager, 'update'>>;

  beforeAll(async () => {
    queryBuilder = {
      addSelect: jest.fn(),
      leftJoinAndSelect: jest.fn(),
      where: jest.fn(),
      getOne: jest.fn(),
    };
    userRepository = {
      create: jest.fn(),
      save: jest.fn(),
      delete: jest.fn(),
      existsBy: jest.fn(),
      createQueryBuilder: jest.fn(),
      update: jest.fn(),
    };
    channelsService = {
      createChannel: jest.fn(),
    };
    txManager = {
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
      ],
    }).compile();

    usersService = moduleRef.get(UsersService);
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  beforeEach(() => {
    userRepository.create.mockReset();
    userRepository.save.mockReset();
    userRepository.delete.mockReset();
    userRepository.existsBy.mockReset();
    userRepository.createQueryBuilder.mockReset();
    userRepository.update.mockReset();
    queryBuilder.addSelect.mockReset();
    queryBuilder.leftJoinAndSelect.mockReset();
    queryBuilder.where.mockReset();
    queryBuilder.getOne.mockReset();
    channelsService.createChannel.mockReset();
    txManager.update.mockReset();

    const defaultUpdateResult: UpdateResult = {
      affected: 1,
      raw: [],
      generatedMaps: [],
    };
    const defaultDeleteResult: DeleteResult = {
      affected: 1,
      raw: [],
    };
    userRepository.update.mockResolvedValue(defaultUpdateResult);
    userRepository.delete.mockResolvedValue(defaultDeleteResult);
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
    it('should save user via userRepository and delegate channel creation to ChannelsService without EntityManager', async () => {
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

      userRepository.save.mockResolvedValueOnce(savedUser);
      channelsService.createChannel.mockResolvedValueOnce(savedChannel);

      const result = await usersService.createUserWithChannel(
        'alice@example.com',
        'hashed-password',
      );

      expect(userRepository.save).toHaveBeenCalledTimes(1);
      expect(channelsService.createChannel).toHaveBeenCalledWith(
        'user-uuid-1',
        'alice@example.com',
      );
      expect(userRepository.delete).not.toHaveBeenCalled();
      expect(result).toBe(savedUser);
      expect(result.channel).toBe(savedChannel);
    });

    it('should translate email 23505 QueryFailedError on user save to EmailAlreadyExistsException without calling ChannelsService', async () => {
      userRepository.save.mockRejectedValueOnce(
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

      expect(channelsService.createChannel).not.toHaveBeenCalled();
      expect(userRepository.delete).not.toHaveBeenCalled();
    });

    it('should rethrow non-email QueryFailedError on user save without converting to EmailAlreadyExistsException', async () => {
      const otherUniqueError = createUniqueViolationError(
        'Key (other_col)=(val) already exists.',
      );
      userRepository.save.mockRejectedValueOnce(otherUniqueError);

      await expect(
        usersService.createUserWithChannel(
          'alice@example.com',
          'hashed-password',
        ),
      ).rejects.toBe(otherUniqueError);

      expect(channelsService.createChannel).not.toHaveBeenCalled();
    });

    it('should rethrow generic errors on user save', async () => {
      const genericError = new Error('Connection terminated unexpectedly');
      userRepository.save.mockRejectedValueOnce(genericError);

      await expect(
        usersService.createUserWithChannel(
          'alice@example.com',
          'hashed-password',
        ),
      ).rejects.toBe(genericError);

      expect(channelsService.createChannel).not.toHaveBeenCalled();
    });

    it('should compensate by deleting user and propagate error when ChannelsService.createChannel fails', async () => {
      const savedUser = Object.assign(new User(), {
        id: 'user-uuid-3',
        email: 'alice@example.com',
        password: 'hashed-password',
      });
      const channelError = new Error('Failed to create channel');

      userRepository.save.mockResolvedValueOnce(savedUser);
      channelsService.createChannel.mockRejectedValueOnce(channelError);

      await expect(
        usersService.createUserWithChannel(
          'alice@example.com',
          'hashed-password',
        ),
      ).rejects.toBe(channelError);

      expect(userRepository.delete).toHaveBeenCalledTimes(1);
      expect(userRepository.delete).toHaveBeenCalledWith('user-uuid-3');
    });

    it('should normalize email with trim and lowercase before creating user and delegating to ChannelsService', async () => {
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

      userRepository.save.mockResolvedValueOnce(savedUser);
      channelsService.createChannel.mockResolvedValueOnce(savedChannel);

      await usersService.createUserWithChannel(
        '  Alice@Example.com  ',
        'hashed-password',
      );

      expect(userRepository.create).toHaveBeenCalledWith({
        email: 'alice@example.com',
        password: 'hashed-password',
      });
      expect(channelsService.createChannel).toHaveBeenCalledWith(
        'user-uuid-4',
        'alice@example.com',
      );
    });
  });

  describe('deleteById', () => {
    it('should delete user via userRepository', async () => {
      await usersService.deleteById('user-uuid-1');

      expect(userRepository.delete).toHaveBeenCalledTimes(1);
      expect(userRepository.delete).toHaveBeenCalledWith('user-uuid-1');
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
