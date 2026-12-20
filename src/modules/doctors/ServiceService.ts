import os from 'os';
import { execSync } from 'child_process';
import { CommandString } from '../../core/types.js';

export interface ServiceStatus {
  name: string;
  isRunning: boolean;
  port?: number;
}

export class ServiceService {
  private execute(command: string, options: { stdio?: 'ignore' | 'inherit' | 'pipe' } = {}): string {
    return execSync(command, {
      encoding: 'utf8',
      ...(options.stdio ? { stdio: options.stdio } : {}),
    });
  }

  private readonly commonServices = [
    { name: 'PostgreSQL', port: 5432, check: 'pg_isready' },
    { name: 'Redis', port: 6379, check: 'redis-cli ping' },
    { name: 'MongoDB', port: 27017, check: 'mongosh --eval "db.adminCommand(\'ping\')"' },
    { name: 'Docker', port: 0, check: 'docker ps' },
    { name: 'Nginx', port: 80, check: 'curl -I http://localhost' }
  ];

  /**
   * Yaygın servislerin durumunu kontrol eder.
   */
  async checkServices(): Promise<ServiceStatus[]> {
    const results: ServiceStatus[] = [];

    for (const service of this.commonServices) {
      let isRunning = false;
      try {
        this.execute(service.check as CommandString);
        isRunning = true;
      } catch (error) {
        // Servis çalışmıyor veya check komutu yok
      }

      // Port bazlı ek kontrol (isteğe bağlı)
      if (!isRunning && service.port > 0) {
        isRunning = this.isPortOpen(service.port);
      }

      results.push({ name: service.name, isRunning, port: service.port });
    }

    return results;
  }

  private isPortOpen(port: number): boolean {
    try {
      const platform = os.platform();
      const cmd = platform === 'win32' 
        ? `netstat -an | findstr :${port}` 
        : `nc -z -w1 localhost ${port}`;
      
      this.execute(cmd as CommandString);
      return true;
    } catch {
      return false;
    }
  }
}
