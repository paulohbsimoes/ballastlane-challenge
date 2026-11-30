import express, { type Express } from 'express';
import helmet from 'helmet';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const require = createRequire(import.meta.url);

export const PUBLIC_DIR = path.resolve(__dirname, '../../../public');
const ALPINE_BUNDLE_PATH = require.resolve('alpinejs/dist/cdn.min.js');

export function createHttpApp(): Express {
  const app = express();

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", "'unsafe-eval'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:'],
        },
      },
    }),
  );

  app.use(express.json({ limit: '16kb' }));

  app.get('/vendor/alpine.min.js', (_req, res) => {
    res.sendFile(ALPINE_BUNDLE_PATH);
  });

  app.use(express.static(PUBLIC_DIR));

  app.get('/api/health', (_req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  return app;
}
