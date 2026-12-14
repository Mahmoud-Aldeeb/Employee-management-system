import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { UsersService } from './users/users.service.js';

/**
 * One-off migration for a database that already has admin accounts: the oldest
 * admin becomes the owner admin, who keeps all three permissions. Every other
 * admin starts with no permissions until the owner grants them.
 */
async function backfill() {
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn'],
  });
  const users = app.get(UsersService);

  const owner = await users.findOwnerAdmin();
  if (owner) {
    console.log(`Owner admin already set: ${owner.email}`);
  } else {
    const first = await users.findOldestAdmin();
    if (!first) {
      console.log('No admin account found. Run the seed first.');
    } else {
      await users.setOwner(first.id);
      console.log(`Owner admin set: ${first.email} (all three permissions)`);
    }
  }

  const admins = await users.listAdmins();
  console.log(
    `${admins.length} admin account(s). Non-owner admins keep only the permissions granted to them.`,
  );

  await app.close();
}

backfill().catch((error) => {
  console.error('Backfill failed:', error);
  process.exit(1);
});
