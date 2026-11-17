import { app } from '@/app';
import { attachRealtime } from '@/lib/dashboards/dashboards-realtime';

const port = Number(process.env.PORT);

const server = app.listen(port, () => {
  console.log(`Server listening on http://localhost:${port}`);
});

attachRealtime(server);
