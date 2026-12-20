import path from 'path';
import fs from 'fs-extra';
import { pathToFileURL } from 'url';
import { logger } from '../../core/utils/index.js';

export interface DoctorPlugin {
  name: string;
  author?: string;
  doctors?: Array<{
    name: string;
    check: () => Promise<{ status: 'OK' | 'WARN' | 'ERROR'; details: string }>;
  }>;
  cleaners?: Array<{
    name: string;
    paths: string[];
  }>;
}

export class PluginService {
  private async exists(path: string): Promise<boolean> {
    return await fs.pathExists(path);
  }

  /**
   * DevDoctor.config.js dosyasını yükler.
   */
  async loadPlugins(): Promise<DoctorPlugin | null> {
    const configPath = path.join(process.cwd(), 'DevDoctor.config.js');
    
    try {
      if (!(await this.exists(configPath))) {
        return null;
      }

      // ESM import için file URL gerekiyor
      const fileUrl = pathToFileURL(configPath).href;
      const module = await import(fileUrl);
      
      return module.default || module;
    } catch (error) {
      logger.error({ configPath, error }, 'Plugin yukleme hatasi');
      return null;
    }
  }
}
