import { env } from '@/core/config';
import { logger } from '@/core/logger';
import { modules } from '@/modules';
import { vizibble } from '@/upstream/client';
import { createApp } from '@/web/app';
import { createInternalApp } from '@/web/internal';

const { PORT, INTERNAL_PORT } = env();
const deps = {
  tools: modules.flatMap((module) => module.tools),
  client: vizibble,
};
const servers = [
  createApp(deps).listen(PORT, () => {
    logger.info(`Vera (MCP) listening on http://localhost:${PORT}`);
  }),
  createInternalApp(deps).listen(INTERNAL_PORT, () => {
    logger.info(`Vera internal endpoint on port ${INTERNAL_PORT} (not for public traffic)`);
  }),
];

function shutdown() {
  logger.info('Shutting down');
  let open = servers.length;
  for (const server of servers) {
    server.close(() => {
      if (--open === 0) process.exit(0);
    });
  }
  // In-flight requests get a few seconds, then the process ends.
  setTimeout(() => process.exit(0), 5_000).unref();
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
