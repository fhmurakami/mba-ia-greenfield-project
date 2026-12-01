import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, QueryFailedError, Repository } from 'typeorm';
import { Channel } from './entities/channel.entity';
import { appendRandomSuffix, sanitizeNickname } from './nickname.util';

interface PostgresDriverError {
  code?: string;
  detail?: string;
}

const PG_UNIQUE_VIOLATION = '23505';
const MAX_NICKNAME_RETRIES = 5;

function isNicknameUniqueViolation(error: unknown): boolean {
  if (!(error instanceof QueryFailedError)) {
    return false;
  }

  const driverError = error.driverError as PostgresDriverError | undefined;
  return (
    driverError?.code === PG_UNIQUE_VIOLATION &&
    (driverError.detail?.includes('(nickname)=') ?? false)
  );
}

@Injectable()
export class ChannelsService {
  constructor(
    @InjectRepository(Channel)
    private readonly channelRepository: Repository<Channel>,
  ) {}

  async createForUser(
    userId: string,
    emailPrefix: string,
    manager?: EntityManager,
  ): Promise<Channel> {
    const baseNickname = sanitizeNickname(emailPrefix);

    const runWithManager = async (
      txManager: EntityManager,
    ): Promise<Channel> => {
      const repo = manager
        ? txManager.getRepository(Channel)
        : this.channelRepository;
      let candidateNickname = baseNickname;

      for (let attempt = 0; attempt <= MAX_NICKNAME_RETRIES; attempt++) {
        const exists = await repo.existsBy({ nickname: candidateNickname });
        if (exists) {
          candidateNickname = appendRandomSuffix(baseNickname);
          continue;
        }

        try {
          return await txManager.transaction(async (subManager) => {
            const channel = this.channelRepository.create({
              name: candidateNickname,
              nickname: candidateNickname,
              description: null,
              user_id: userId,
            });
            return subManager.save(Channel, channel);
          });
        } catch (error: unknown) {
          if (isNicknameUniqueViolation(error)) {
            candidateNickname = appendRandomSuffix(baseNickname);
            continue;
          }
          throw error;
        }
      }

      throw new Error('Failed to create channel after maximum retries');
    };

    return manager
      ? runWithManager(manager)
      : this.channelRepository.manager.transaction(runWithManager);
  }
}
