#!/usr/bin/env node
import { AppController } from './controllers/index.js';
import { logger } from './core/utils/index.js';
import { CLI_HELP, parseCliArgs } from './config/index.js';

/**
 * Uygulamanın giriş noktası.
 * Etkileşimli menüyü başlatır veya --check/--json için tek seferlik rapor üretir.
 */
async function bootstrap() {
  const options = parseCliArgs();

  if (options.help) {
    console.log(CLI_HELP);
    return;
  }

  const controller = new AppController(options);

  if (options.version) {
    console.log(`DevDoctor v${controller.getVersion()}`);
    return;
  }

  if (options.json || options.check) {
    const report = await controller.runCheck();
    const output = options.json
      ? JSON.stringify(report)
      : JSON.stringify(report, null, 2);
    console.log(output);
    return;
  }

  await controller.run();
}

bootstrap().catch((err) => {
  logger.fatal({ err }, 'Uygulama baslatilirken kritik hata');
  console.error('Kritik bir hata oluştu. Detaylar ~/.DevDoctor.log dosyasında.');
  process.exit(1);
});
