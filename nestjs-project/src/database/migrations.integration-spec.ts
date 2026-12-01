import { DataSource } from 'typeorm';
import { createTestDataSource } from '../../test/create-test-data-source';

jest.setTimeout(15000);

const DOMAIN_TABLES = [
  'channels',
  'refresh_tokens',
  'users',
  'verification_tokens',
] as const;

const MANAGED_TABLES = [
  'channels',
  'migrations',
  'refresh_tokens',
  'users',
  'verification_tokens',
] as const;

const EXPECTED_MIGRATIONS = [
  'CreateUsersAndChannels1795664574749',
  'CreateAuthTokens1795729613172',
];

const EXPECTED_INDEXES = [
  'IDX_19d8484a0754cd015ca11302a5',
  'IDX_3ddc983c5f7bcf132fd8732c3f',
  'IDX_46561d7f0169611662bbc8f542',
  'IDX_7206f3188618d4f2070dec26cc',
  'IDX_a7838d2ba25be1342091b6695f',
];

const EXPECTED_FOREIGN_KEYS = [
  'FK_23dc7937150c9567d37869313ce',
  'FK_31d2079dc4079b80517d31cf4f2',
  'FK_3ddc983c5f7bcf132fd8732c3f4',
];

interface TableNameRow {
  table_name: string;
}

interface ConstraintRow {
  table_name: string;
  constraint_name: string;
}

interface IndexRow {
  indexname: string;
}

interface TypeRow {
  typname: string;
}

async function assertSchemaUp(dataSource: DataSource): Promise<void> {
  const [tables, uniqueConstraints, foreignKeys, indexes, enumTypes] =
    (await Promise.all([
      dataSource.query(
        `SELECT table_name
         FROM information_schema.tables
         WHERE table_schema = 'public' AND table_name = ANY($1)
         ORDER BY table_name`,
        [MANAGED_TABLES],
      ),
      dataSource.query(
        `SELECT table_name, constraint_name
         FROM information_schema.table_constraints
         WHERE table_schema = 'public'
           AND constraint_type = 'UNIQUE'
           AND table_name = ANY($1)
         ORDER BY table_name, constraint_name`,
        [DOMAIN_TABLES],
      ),
      dataSource.query(
        `SELECT table_name, constraint_name
         FROM information_schema.table_constraints
         WHERE table_schema = 'public'
           AND constraint_type = 'FOREIGN KEY'
           AND table_name = ANY($1)
         ORDER BY constraint_name`,
        [DOMAIN_TABLES],
      ),
      dataSource.query(
        `SELECT indexname
         FROM pg_indexes
         WHERE schemaname = 'public'
           AND tablename = ANY($1)
           AND indexname LIKE 'IDX_%'
         ORDER BY indexname`,
        [DOMAIN_TABLES],
      ),
      dataSource.query(
        `SELECT typname
         FROM pg_type
         WHERE typname = 'verification_tokens_type_enum'`,
      ),
    ])) as [
      TableNameRow[],
      ConstraintRow[],
      ConstraintRow[],
      IndexRow[],
      TypeRow[],
    ];

  expect(tables.map((row) => row.table_name)).toEqual([...MANAGED_TABLES]);
  expect(uniqueConstraints).toEqual([
    {
      table_name: 'channels',
      constraint_name: 'REL_23dc7937150c9567d37869313c',
    },
    {
      table_name: 'channels',
      constraint_name: 'UQ_a221f571edb63f68938f1bdd969',
    },
    { table_name: 'users', constraint_name: 'UQ_97672ac88f789774dd47f7c8be3' },
  ]);
  expect(foreignKeys.map((row) => row.constraint_name)).toEqual(
    EXPECTED_FOREIGN_KEYS,
  );
  expect(indexes.map((row) => row.indexname)).toEqual(EXPECTED_INDEXES);
  expect(enumTypes.map((row) => row.typname)).toEqual([
    'verification_tokens_type_enum',
  ]);
}

describe('TypeORM migrations (integration)', () => {
  let tempDbName: string;
  let maintenanceDataSource: DataSource;
  let tempDataSource: DataSource;

  beforeAll(async () => {
    tempDbName = `streamtube_migrations_test_${Date.now()}_${process.pid}`;
    if (!/^[a-z0-9_]+$/.test(tempDbName)) {
      throw new Error(`Invalid temporary database name: ${tempDbName}`);
    }

    maintenanceDataSource = await createTestDataSource([], {
      database: 'postgres',
    });
    await maintenanceDataSource.query(`CREATE DATABASE "${tempDbName}"`);

    tempDataSource = await createTestDataSource([], {
      database: tempDbName,
      migrations: ['src/database/migrations/*.ts'],
    });
    await tempDataSource.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');
  });

  afterAll(async () => {
    if (tempDataSource?.isInitialized) {
      await tempDataSource.destroy();
    }

    if (maintenanceDataSource?.isInitialized) {
      await maintenanceDataSource.query(
        `SELECT pg_terminate_backend(pid)
         FROM pg_stat_activity
         WHERE datname = $1 AND pid <> pg_backend_pid()`,
        [tempDbName],
      );
      await maintenanceDataSource.query(
        `DROP DATABASE IF EXISTS "${tempDbName}"`,
      );
      await maintenanceDataSource.destroy();
    }
  });

  it('should execute up -> down -> up migrations cleanly in an isolated temporary database', async () => {
    const applied = await tempDataSource.runMigrations();
    expect(applied.map((migration) => migration.name)).toEqual(
      EXPECTED_MIGRATIONS,
    );
    await assertSchemaUp(tempDataSource);

    for (let i = 0; i < applied.length; i++) {
      await tempDataSource.undoLastMigration();
    }

    const [remainingTables, remainingEnums, remainingMigrations] =
      (await Promise.all([
        tempDataSource.query(
          `SELECT table_name
           FROM information_schema.tables
           WHERE table_schema = 'public' AND table_name = ANY($1)`,
          [DOMAIN_TABLES],
        ),
        tempDataSource.query(
          `SELECT typname
           FROM pg_type
           WHERE typname = 'verification_tokens_type_enum'`,
        ),
        tempDataSource.query(`SELECT name FROM "migrations"`),
      ])) as [TableNameRow[], TypeRow[], Array<{ name: string }>];

    expect(remainingTables).toEqual([]);
    expect(remainingEnums).toEqual([]);
    expect(remainingMigrations).toEqual([]);

    const reapplied = await tempDataSource.runMigrations();
    expect(reapplied.map((migration) => migration.name)).toEqual(
      EXPECTED_MIGRATIONS,
    );
    await assertSchemaUp(tempDataSource);
  });
});
