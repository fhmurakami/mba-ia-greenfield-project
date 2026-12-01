import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  DataSource,
  EntityManager,
  QueryFailedError,
  Repository,
} from 'typeorm';
import { ChannelsService } from '../channels/channels.service';
import { EmailAlreadyExistsException } from '../common/exceptions/domain.exception';
import { normalizeEmail } from '../common/utils/email.util';
import { User } from './entities/user.entity';

interface PostgresDriverError {
  code?: string;
  detail?: string;
  constraint?: string;
}

const PG_UNIQUE_VIOLATION = '23505';
const EMAIL_COLUMN = 'email';

function isEmailUniqueViolation(error: unknown): boolean {
  if (!(error instanceof QueryFailedError)) {
    return false;
  }

  const driverError = error.driverError as PostgresDriverError | undefined;
  return (
    driverError?.code === PG_UNIQUE_VIOLATION &&
    (driverError.detail?.includes(`(${EMAIL_COLUMN})=`) ?? false)
  );
}

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly channelsService: ChannelsService,
    private readonly dataSource: DataSource,
  ) {}

  async existsByEmail(email: string): Promise<boolean> {
    return this.userRepository.existsBy({ email: normalizeEmail(email) });
  }

  async createUserWithChannel(
    email: string,
    hashedPassword: string,
    manager?: EntityManager,
  ): Promise<User> {
    const normalizedEmail = normalizeEmail(email);
    const emailPrefix = normalizedEmail.split('@')[0] ?? '';

    const runInTransaction = async (
      txManager: EntityManager,
    ): Promise<User> => {
      const user = this.userRepository.create({
        email: normalizedEmail,
        password: hashedPassword,
      });

      let savedUser: User;
      try {
        savedUser = await txManager.save(User, user);
      } catch (error: unknown) {
        if (isEmailUniqueViolation(error)) {
          throw new EmailAlreadyExistsException();
        }
        throw error;
      }

      savedUser.channel = await this.channelsService.createForUser(
        savedUser.id,
        emailPrefix,
        txManager,
      );
      return savedUser;
    };

    return manager
      ? runInTransaction(manager)
      : this.dataSource.transaction(runInTransaction);
  }

  async findByEmail(email: string): Promise<User | null> {
    const normalizedEmail = normalizeEmail(email);
    return this.userRepository
      .createQueryBuilder('user')
      .addSelect('user.password')
      .leftJoinAndSelect('user.channel', 'channel')
      .where('user.email = :email', { email: normalizedEmail })
      .getOne();
  }

  async findById(id: string): Promise<User | null> {
    return this.userRepository.findOneBy({ id });
  }

  async markEmailConfirmed(
    userId: string,
    manager?: EntityManager,
  ): Promise<void> {
    await (manager
      ? manager.update(User, { id: userId }, { is_confirmed: true })
      : this.userRepository.update({ id: userId }, { is_confirmed: true }));
  }

  async updatePassword(
    userId: string,
    hashedPassword: string,
    manager?: EntityManager,
  ): Promise<void> {
    await (manager
      ? manager.update(User, { id: userId }, { password: hashedPassword })
      : this.userRepository.update(
          { id: userId },
          { password: hashedPassword },
        ));
  }
}
