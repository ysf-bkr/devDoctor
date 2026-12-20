import path from 'path';
import { logger } from './utils/index.js';
import fs from 'fs-extra';
import { execSync } from 'child_process';
import type { CommandString } from './types.js';

export type PackageManagerName = 'pnpm' | 'yarn' | 'bun' | 'npm';

export interface PackageManagerInfo {
  /** Fiilen kullanılacak paket yöneticisi. */
  name: PackageManagerName;
  /** Lockfile'ın işaret ettiği paket yöneticisi (yoksa null). */
  declared: PackageManagerName | null;
  /** Bulunan lockfile adı (yoksa null). */
  lockfile: string | null;
  version: string | null;
  available: boolean;
}

interface Candidate {
  name: PackageManagerName;
  lockfiles: string[];
  checkCmd: string;
}

/**
 * Öncelik sırası pnpm-first. npm yoksa sistemde başka bir araç varsa ona düşülür.
 */
const CANDIDATES: Candidate[] = [
  { name: 'pnpm', lockfiles: ['pnpm-lock.yaml'], checkCmd: 'pnpm --version' },
  { name: 'yarn', lockfiles: ['yarn.lock'], checkCmd: 'yarn --version' },
  { name: 'bun', lockfiles: ['bun.lock', 'bun.lockb'], checkCmd: 'bun --version' },
  { name: 'npm', lockfiles: ['package-lock.json', 'npm-shrinkwrap.json'], checkCmd: 'npm --version' },
];

/**
 * Projenin kullandığı paket yöneticisini lockfile üzerinden, yoksa sistemde
 * kurulu olan araçlar üzerinden tespit eder.
 *
 * Kural: lockfile pnpm diyorsa pnpm kullanılır; pnpm kurulu değilse sıradaki
 * kurulu araç seçilir ve `declared` alanı korunur. Böylece npm olmayan
 * ortamlarda Project Doctor çalışmaya devam eder.
 */
export class PackageManagerService {
  private async exists(path: string): Promise<boolean> {
    return await fs.pathExists(path);
  }

  private isInstalled(command: string): boolean {
    try {
      execSync(command, { stdio: 'ignore' });
      return true;
    } catch {
      return false;
    }
  }

  private execute(command: string): string {
    return execSync(command, { encoding: 'utf8' });
  }
  async detect(projectPath: string = process.cwd()): Promise<PackageManagerInfo> {
    let declared: PackageManagerName | null = null;
    let lockfile: string | null = null;

    for (const candidate of CANDIDATES) {
      for (const file of candidate.lockfiles) {
        if (await this.exists(path.join(projectPath, file))) {
          declared = candidate.name;
          lockfile = file;
          break;
        }
      }
      if (declared) break;
    }

    const declaredCandidate = declared
      ? CANDIDATES.find(candidate => candidate.name === declared)
      : undefined;

    if (declaredCandidate && this.isInstalled(declaredCandidate.checkCmd)) {
      return {
        name: declaredCandidate.name,
        declared,
        lockfile,
        version: this.readVersion(declaredCandidate),
        available: true,
      };
    }

    for (const candidate of CANDIDATES) {
      if (this.isInstalled(candidate.checkCmd)) {
        return {
          name: candidate.name,
          declared,
          lockfile,
          version: this.readVersion(candidate),
          available: true,
        };
      }
    }

    logger.warn({ declared, lockfile }, 'Kurulu paket yoneticisi bulunamadi');
    return {
      name: declared ?? 'pnpm',
      declared,
      lockfile,
      version: null,
      available: false,
    };
  }

  private readVersion(candidate: Candidate): string | null {
    try {
      return this.execute(candidate.checkCmd as CommandString).trim() || null;
    } catch (error) {
      logger.debug({ cmd: candidate.checkCmd, error }, 'Paket yoneticisi surumu alinamadi');
      return null;
    }
  }
}
