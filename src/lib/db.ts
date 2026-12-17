import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis as unknown as {
  __gsPrisma?: PrismaClient;
};

export const prisma =
  globalForPrisma.__gsPrisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error']
  });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.__gsPrisma = prisma;
}
