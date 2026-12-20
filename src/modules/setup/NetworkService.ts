import os from 'os';
import { execSync } from 'child_process';
import { logger } from '../../core/utils/index.js';
import { CommandString } from '../../core/types.js';
import { PackageManagerService } from '../../core/PackageManagerService.js';

export interface PortInfo {
  port: string;
  pid: string;
  process: string;
}

export class NetworkService {
  private execute(command: string, options: { stdio?: 'ignore' | 'inherit' | 'pipe' } = {}): string {
    return execSync(command, {
      encoding: 'utf8',
      ...(options.stdio ? { stdio: options.stdio } : {}),
    });
  }

  /**
   * Aktif dinlenen portları ve bunları kullanan süreçleri listeler.
   */
  async getActivePorts(): Promise<PortInfo[]> {
    try {
      const platform = os.platform();
      let cmd = '';
      
      if (platform === 'darwin' || platform === 'linux') {
        cmd = 'lsof -i -P -n | grep LISTEN';
      } else {
        cmd = 'netstat -ano | findstr LISTENING';
      }

      const output = this.execute(cmd as CommandString);
      return this.parsePorts(output, platform);
    } catch (error) {
      logger.debug({ error }, 'Portlar listelenemedi');
      return [];
    }
  }

  /**
   * Belirli bir PID'ye sahip süreci sonlandırır.
   */
  async killProcess(pid: string): Promise<boolean> {
    // PID doğrudan kabuğa girdiği için sadece sayısal değer kabul et.
    const safePid = Number.parseInt(pid, 10);
    if (!Number.isSafeInteger(safePid) || safePid <= 0) {
      logger.warn({ pid }, 'Gecersiz PID, islem sonlandirilmadi');
      return false;
    }

    try {
      const cmd = os.platform() === 'win32'
        ? `taskkill /F /PID ${safePid}`
        : `kill -9 ${safePid}`;
      this.execute(cmd as CommandString);
      return true;
    } catch (error) {
      logger.error({ pid: safePid, error }, 'Surec sonlandirilamadi');
      return false;
    }
  }

  /**
   * NPM registry hızını test eder (ms cinsinden).
   */
  async pingNpm(): Promise<number> {
    const start = Date.now();
    try {
      await fetch('https://registry.npmjs.org', {
        method: 'HEAD',
        signal: AbortSignal.timeout(3000),
      });
      return Date.now() - start;
    } catch {
      return 9999;
    }
  }

  /**
   * NPM registry adresini değiştirir.
   */
  async setNpmRegistry(url: string): Promise<boolean> {
    try {
      const pm = await new PackageManagerService().detect();
      if (pm.name === 'pnpm') {
        this.execute(`pnpm config set registry ${url}` as CommandString);
        return true;
      }
      if (pm.name === 'yarn') {
        this.execute(`yarn config set registry ${url}` as CommandString);
        return true;
      }
      if (pm.name === 'bun') {
        this.execute(`bun config set registry ${url}` as CommandString);
        return true;
      }
      logger.info({ url }, 'NPM registry reconfigure skipped; use pnpm/yarn/bun.');
      return false;
    } catch (error) {
      logger.error({ url, error }, 'Registry degistirilemedi');
      return false;
    }
  }

  private parsePorts(output: string, platform: string): PortInfo[] {
    const lines = output.trim().split('\n');
    const results: PortInfo[] = [];

    lines.forEach(line => {
      const parts = line.split(/\s+/).filter(Boolean);
      if (platform === 'darwin' || platform === 'linux') {
        const namePart = parts[8] || '';
        const portMatch = namePart.match(/:(\d+)$/);
        
        if (portMatch && parts[0] && parts[1]) {
          results.push({
            process: parts[0],
            pid: parts[1],
            port: portMatch[1] as string
          });
        }
      } else {
        const addrPart = parts[1] || '';
        const portMatch = addrPart.match(/:(\d+)$/);
        const pidPart = parts[4];
        
        if (portMatch && pidPart) {
          results.push({
            process: 'Unknown',
            pid: pidPart,
            port: portMatch[1] as string
          });
        }
      }
    });

    return results;
  }
}
