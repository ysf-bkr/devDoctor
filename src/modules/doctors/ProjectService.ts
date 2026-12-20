import { logger } from '../../core/utils/index.js';
import { execSync } from 'child_process';
import { CommandString } from '../../core/types.js';
import { t } from '../../config/index.js';
import {
  PackageManagerService,
  PackageManagerInfo,
  PackageManagerName,
} from '../../core/PackageManagerService.js';

export interface ProjectReport {
  name: string;
  status: 'OK' | 'OUTDATED' | 'VULNERABLE' | 'ERROR';
  details: string;
}

interface PmCommands {
  outdated: string;
  audit: string;
  update: string;
  auditFix: string;
}

/** Her paket yöneticisi için kullanılacak komutlar. */
const COMMANDS: Record<PackageManagerName, PmCommands> = {
  pnpm: {
    outdated: 'pnpm outdated --json',
    audit: 'pnpm audit --json',
    update: 'pnpm update',
    auditFix: 'pnpm audit --fix',
  },
  yarn: {
    outdated: 'yarn outdated --json',
    audit: 'yarn audit --json',
    update: 'yarn upgrade',
    auditFix: 'yarn upgrade --latest',
  },
  bun: {
    outdated: 'bun outdated --json',
    audit: 'bun audit --json',
    update: 'bun update',
    auditFix: 'bun audit --fix',
  },
  npm: {
    outdated: 'npm outdated --json',
    audit: 'npm audit --json',
    update: 'npm update',
    auditFix: 'npm audit fix',
  },
};

export class ProjectService {
  private execute(command: string, options: { stdio?: 'ignore' | 'inherit' | 'pipe' } = {}): string {
    return execSync(command, {
      encoding: 'utf8',
      ...(options.stdio ? { stdio: options.stdio } : {}),
    });
  }
  constructor(
    private readonly packageManagerService = new PackageManagerService()
  ) {}

  /** Controller'a tespit edilen paket yöneticisini göstermek için. */
  async getPackageManager(projectPath: string = process.cwd()): Promise<PackageManagerInfo> {
    return await this.packageManagerService.detect(projectPath);
  }

  /**
   * Proje bağımlılıklarının güncelliğini kontrol eder.
   * Lockfile'a göre pnpm/yarn/bun/npm seçilir; npm kurulu olmak zorunda değil.
   */
  async checkOutdated(): Promise<ProjectReport> {
    const pm = await this.getPackageManager();
    if (!pm.available) {
      return {
        name: `${pm.name} outdated`,
        status: 'ERROR',
        details: t('pm_not_available', { name: pm.name }),
      };
    }

    const name = `${pm.name} outdated`;
    const cmd = COMMANDS[pm.name].outdated as CommandString;

    try {
      const output = this.execute(cmd);
      const count = this.parseOutdated(output, pm.name);
      return {
        name,
        status: count > 0 ? 'OUTDATED' : 'OK',
        details: count > 0
          ? t('proj_outdated_count', { count: String(count) })
          : t('proj_up_to_date'),
      };
    } catch (error: any) {
      if (error.stdout) {
        const count = this.parseOutdated(error.stdout.toString(), pm.name);
        if (count > 0) {
          return {
            name,
            status: 'OUTDATED',
            details: t('proj_outdated_count', { count: String(count) }),
          };
        }
      }
      logger.debug({ error, pm: pm.name }, 'Paket guncellik kontrolu basarisiz');
      return { name, status: 'ERROR', details: t('proj_audit_fail') };
    }
  }

  /** Güvenlik açığı olan paketleri tarar. */
  async checkVulnerabilities(): Promise<ProjectReport> {
    const pm = await this.getPackageManager();
    if (!pm.available) {
      return {
        name: `${pm.name} audit`,
        status: 'ERROR',
        details: t('pm_not_available', { name: pm.name }),
      };
    }

    const name = `${pm.name} audit`;
    const cmd = COMMANDS[pm.name].audit as CommandString;

    try {
      const output = this.execute(cmd);
      const total = this.parseAuditTotal(output);
      return {
        name,
        status: total > 0 ? 'VULNERABLE' : 'OK',
        details: total > 0
          ? t('proj_vulnerabilities_count', { count: String(total) })
          : t('proj_no_vulnerabilities'),
      };
    } catch (error: any) {
      if (error.stdout) {
        const total = this.parseAuditTotal(error.stdout.toString());
        return {
          name,
          status: total > 0 ? 'VULNERABLE' : 'OK',
          details: total > 0
            ? t('proj_vulnerabilities_count', { count: String(total) })
            : t('proj_no_vulnerabilities'),
        };
      }
      return { name, status: 'ERROR', details: t('proj_audit_fail') };
    }
  }

  /** Bağımlılıkları günceller. */
  async fixOutdated(): Promise<string> {
    const pm = await this.getPackageManager();
    if (!pm.available) return t('pm_not_available', { name: pm.name });

    try {
      return this.execute(COMMANDS[pm.name].update as CommandString);
    } catch (error) {
      logger.error({ error, pm: pm.name }, 'Paket guncelleme hatasi');
      return t('proj_update_error');
    }
  }

  /** Güvenlik açıklarını onarır. */
  async fixVulnerabilities(): Promise<string> {
    const pm = await this.getPackageManager();
    if (!pm.available) return t('pm_not_available', { name: pm.name });

    try {
      return this.execute(COMMANDS[pm.name].auditFix as CommandString);
    } catch (error) {
      logger.error({ error, pm: pm.name }, 'Guvenlik acigi onarma hatasi');
      return t('proj_audit_fix_error');
    }
  }

  private parseOutdated(output: string, pm: PackageManagerName): number {
    const text = output.trim();
    if (!text) return 0;

    if (pm === 'yarn') {
      return text.split('\n').filter(line => {
        try {
          const parsed: any = JSON.parse(line);
          return parsed?.type === 'outdated';
        } catch {
          return false;
        }
      }).length;
    }

    try {
      const data: any = JSON.parse(text);
      if (Array.isArray(data)) return data.length;
      if (typeof data === 'object' && data !== null) return Object.keys(data).length;
    } catch {
      // Düz metin çıktı (pnpm --json desteklemiyorsa) — satır sayısına düş.
    }

    return text.split('\n').filter(line => {
      const trimmed = line.trim();
      return trimmed.length > 0 && !/^package\b/i.test(trimmed);
    }).length;
  }

  private parseAuditTotal(output: string): number {
    const text = output.trim();
    if (!text) return 0;

    const readTotal = (value: string): number | null => {
      try {
        const data: any = JSON.parse(value);
        const total = data?.metadata?.vulnerabilities?.total ?? data?.vulnerabilities?.total;
        return typeof total === 'number' ? total : null;
      } catch {
        return null;
      }
    };

    const whole = readTotal(text);
    if (whole !== null) return whole;

    let total = 0;
    for (const line of text.split('\n')) {
      const parsed = readTotal(line);
      if (parsed !== null) total += parsed;
    }
    return total;
  }
}
