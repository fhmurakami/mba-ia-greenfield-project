import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, QueryFailedError, Repository } from 'typeorm';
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
  ) {}

  async existsByEmail(email: string): Promise<boolean> {
    return this.userRepository.existsBy({ email: normalizeEmail(email) });
  }

  async createUserWithChannel(
    email: string,
    hashedPassword: string,
  ): Promise<User> {
    const normalizedEmail = normalizeEmail(email);
    const user = this.userRepository.create({
      email: normalizedEmail,
      password: hashedPassword,
    });

    let savedUser: User;
    try {
      savedUser = await this.userRepository.save(user);
    } catch (error: unknown) {
      if (isEmailUniqueViolation(error)) {
        throw new EmailAlreadyExistsException();
      }
      throw error;
    }

    try {
      savedUser.channel = await this.channelsService.createChannel(
        savedUser.id,
        normalizedEmail,
      );
      return savedUser;
    } catch (error: unknown) {
      await this.userRepository.delete(savedUser.id);
      throw error;
    }
  }

  async deleteById(id: string): Promise<void> {
    await this.userRepository.delete(id);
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
