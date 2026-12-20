import path from 'path';
import fs from 'fs-extra';
import os from 'os';
import { z } from 'zod';
import { logger } from '../../core/utils/index.js';

export const ConfigSchema = z.object({
  // Varsayılan yok: ilk çalıştırmada dil seçimi gerçekten sorulabilsin.
  locale: z.enum(['en', 'tr']).optional(),
  dryRun: z.boolean().default(false),
  customCleanPaths: z.array(z.string()).default([]),
  lastRun: z.string().optional()
});

export type Config = z.infer<typeof ConfigSchema>;

export class ConfigService {
  private async copy(src: string, dest: string): Promise<void> {
    await fs.copy(src, dest);
  }
  private async ensureDir(path: string): Promise<void> {
    await fs.ensureDir(path);
  }
  private async exists(path: string): Promise<boolean> {
    return await fs.pathExists(path);
  }
  private async stat(path: string): Promise<import('fs').Stats> {
    return await fs.stat(path);
  }
  private async read(): Promise<any | null> {
    const configPath = path.join(os.homedir(), '.DevDoctorrc.json');
    if (!(await fs.pathExists(configPath))) {
      return null;
    }
    try {
      return await fs.readJson(configPath);
    } catch {
      return null;
    }
  }
  private async write(config: any): Promise<void> {
    const configPath = path.join(os.homedir(), '.DevDoctorrc.json');
    await fs.writeJson(configPath, config, { spaces: 2 });
  }
  private config: Config = ConfigSchema.parse({});
  private readonly homeDir = os.homedir();
  private readonly backupDir = path.join(os.homedir(), '.DevDoctor-backups');
  private readonly dotFiles = [
    '.zshrc',
    '.bashrc',
    '.profile',
    '.gitconfig',
    '.vimrc',
    '.npmrc',
    '.pnpm-shell-completion',
    'Documents/PowerShell/Microsoft.PowerShell_profile.ps1',
    'Documents/WindowsPowerShell/Microsoft.PowerShell_profile.ps1'
  ];


  async load(): Promise<Config> {
    try {
      const data = await this.read();
      this.config = ConfigSchema.parse(data || {});
      return this.config;
    } catch (error) {
      logger.warn({ error }, 'Ayarlar yuklenirken hata olustu, varsayilanlar kullaniliyor');
      return this.config;
    }
  }

  async save(updates: Partial<Config>): Promise<void> {
    try {
      this.config = ConfigSchema.parse({ ...this.config, ...updates });
      await this.write(this.config);
    } catch (error) {
      logger.error({ error }, 'Ayarlar kaydedilemedi');
    }
  }

  get<K extends keyof Config>(key: K): Config[K] {
    return this.config[key];
  }

  /**
   * Kritik ayar dosyalarını yedekler.
   */
  async backupConfigs(): Promise<{ backedUp: string[]; skipped: string[]; path: string }> {
    await this.ensureDir(this.backupDir);
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const sessionDir = path.join(this.backupDir, timestamp);
    await this.ensureDir(sessionDir);

    const backedUp: string[] = [];
    const skipped: string[] = [];

    for (const file of this.dotFiles) {
      const source = path.join(this.homeDir, file);
      if (await this.exists(source)) {
        await this.copy(source, path.join(sessionDir, file));
        backedUp.push(file);
      } else {
        skipped.push(file);
      }
    }

    return { backedUp, skipped, path: sessionDir };
  }

  /**
   * Mevcut ayar dosyalarının listesini ve boyutlarını döndürür.
   */
  async listConfigs(): Promise<Array<{ name: string; size: string; exists: boolean }>> {
    const results = [];
    for (const file of this.dotFiles) {
      const filePath = path.join(this.homeDir, file);
      const exists = await this.exists(filePath);
      let size = '0 B';

      if (exists) {
        const stats = await this.stat(filePath);
        size = this.formatSize(stats.size);
      }

      results.push({ name: file, size, exists });
    }
    return results;
  }

  private formatSize(bytes: number): string {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }
}
