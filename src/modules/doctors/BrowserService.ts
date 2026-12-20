import path from 'path';
import fs from 'fs-extra';
import os from 'os';
import { logger } from '../../core/utils/index.js';

export class BrowserService {
  private async exists(path: string): Promise<boolean> {
    return await fs.pathExists(path);
  }
  private async readdir(path: string): Promise<string[]> {
    return await fs.readdir(path);
  }
  private async remove(path: string): Promise<void> {
    await fs.remove(path);
  }

  /**
   * Tarayıcı önbellek dizinlerini temizler.
   */
  async cleanCaches(): Promise<{ cleaned: string[]; failed: string[] }> {
    const platform = os.platform();
    const home = os.homedir();
    const paths: string[] = [];

    if (platform === 'darwin') {
      paths.push(
        path.join(home, 'Library/Caches/Google/Chrome'),
        path.join(home, 'Library/Caches/com.apple.Safari'),
        path.join(home, 'Library/Application Support/Firefox/Profiles')
      );
    } else if (platform === 'win32') {
      const localApp = process.env.LOCALAPPDATA || '';
      paths.push(
        path.join(localApp, 'Google/Chrome/User Data/Default/Cache'),
        path.join(localApp, 'Microsoft/Edge/User Data/Default/Cache')
      );
    } else if (platform === 'linux') {
      paths.push(
        path.join(home, '.cache/google-chrome'),
        path.join(home, '.mozilla/firefox/*.default-release/cache2')
      );
    }

    const cleaned: string[] = [];
    const failed: string[] = [];

    for (const p of paths) {
      try {
        if (await this.exists(p)) {
          // Önbellek dizini içini boşalt
          const files = await this.readdir(p);
          for (const file of files) {
            await this.remove(path.join(p, file));
          }
          cleaned.push(p);
        }
      } catch (error) {
        logger.warn({ path: p, error }, 'Tarayici onbellegi temizlenemedi');
        failed.push(p);
      }
    }

    return { cleaned, failed };
  }
}
