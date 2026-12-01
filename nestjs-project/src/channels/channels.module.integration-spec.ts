import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken, TypeOrmModule } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { getTestTypeOrmOptions } from '../../test/create-test-data-source';
import { User } from '../users/entities/user.entity';
import { ChannelsModule } from './channels.module';
import { ChannelsService } from './channels.service';
import { Channel } from './entities/channel.entity';

describe('ChannelsModule (integration)', () => {
  let moduleRef: TestingModule;

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [
        TypeOrmModule.forRoot(getTestTypeOrmOptions([User, Channel])),
        ChannelsModule,
      ],
    }).compile();
  });

  afterAll(async () => {
    if (moduleRef) {
      await moduleRef.close();
    }
  });

  it('should compile independently without importing UsersModule and export ChannelsService and Channel repository', () => {
    expect(moduleRef).toBeDefined();

    const channelsService = moduleRef.get(ChannelsService);
    const channelRepo = moduleRef.get<Repository<Channel>>(
      getRepositoryToken(Channel),
    );

    expect(channelsService).toBeDefined();
    expect(channelRepo).toBeDefined();
  });
});
