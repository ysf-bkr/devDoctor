import pino from 'pino';
import os from 'os';
import path from 'path';

// Kullanıcının çalıştığı projeyi kirletmemek için log ev dizinine yazılır.
const logFilePath = process.env.DEV_DOCTOR_LOG
  ? process.env.DEV_DOCTOR_LOG
  : path.join(os.homedir(), '.DevDoctor.log');

/**
 * Standardize edilmis Logger.
 * Terminal kirliligini onlemek icin loglar dosyaya yazilir.
 */
export const logger = pino({
  level: process.env.LOG_LEVEL || 'info',
  serializers: {
    err: pino.stdSerializers.err,
    error: pino.stdSerializers.err
  },
  base: {
    pid: process.pid,
    hostname: 'local'
  }
}, pino.destination(logFilePath));
