import { app } from '@/app';
import { logger } from '@/lib/core/logger';
import { attachRealtime } from '@/lib/dashboards/dashboards-realtime';

const port = Number(process.env.PORT);

const server = app.listen(port, () => {
  logger.info('Server listening', { url: `http://localhost:${port}` });
});

attachRealtime(server);
