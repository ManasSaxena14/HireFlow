import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { loadEnvFile } from '@hireflow/shared/node';
import { sql } from 'kysely';
import { AppModule } from './app.module.js';
import { configureApp } from './app.setup.js';
import { ConfigService } from './config/config.service.js';
import { Database } from './database/database.js';

loadEnvFile();

const app = await NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: true });
configureApp(app);
await app.listen(app.get(ConfigService).env.PORT);
// Opens the first database link now, so a sleeping database wakes alongside the server instead
// of after it, while the first visitor's request is still on its way.
sql`select 1`.execute(app.get(Database)).catch(() => undefined);
// Tells the start script the API is answering, so it can start the worker without slowing this.
process.send?.('ready');
