import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { QueryFailedError, Repository } from 'typeorm';
import { Channel } from './entities/channel.entity';
import {
  appendRandomSuffix,
  extractEmailPrefix,
  sanitizeNickname,
} from './nickname.util';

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

  async createChannel(userId: string, email: string): Promise<Channel> {
    const baseNickname = sanitizeNickname(extractEmailPrefix(email));

    return this.channelRepository.manager.transaction(async (txManager) => {
      const repo = txManager.getRepository(Channel);
      let candidateNickname = baseNickname;

      for (let attempt = 0; attempt <= MAX_NICKNAME_RETRIES; attempt++) {
        const exists = await repo.existsBy({ nickname: candidateNickname });
        if (exists) {
          candidateNickname = appendRandomSuffix(baseNickname);
          continue;
        }

        try {
          return await txManager.transaction(async (subManager) => {
            const subRepo = subManager.getRepository(Channel);
            const channel = subRepo.create({
              name: candidateNickname,
              nickname: candidateNickname,
              description: null,
              user_id: userId,
            });
            return subRepo.save(channel);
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
    });
  }
}
