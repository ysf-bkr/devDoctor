import { logger } from '../../core/utils/index.js';
import { execSync } from 'child_process';
import { CommandString } from '../../core/types.js';

export class GitService {
  private execute(command: string, options: { stdio?: 'ignore' | 'inherit' | 'pipe' } = {}): string {
    return execSync(command, {
      encoding: 'utf8',
      ...(options.stdio ? { stdio: options.stdio } : {}),
    });
  }
  private isInsideRepo(): boolean {
    try {
      execSync('git rev-parse --is-inside-work-tree', { stdio: 'ignore' });
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Mevcut dizinin bir git reposu olup olmadığını kontrol eder.
   */
  isRepo(): boolean {
    return this.isInsideRepo();
  }

  /**
   * Takip edilmeyen dosyaları (untracked) ve git cache'ini temizler.
   */
  async cleanRepo(): Promise<{ output: string }> {
    try {
      if (!this.isInsideRepo()) {
        return { output: 'Hata: Git deposu bulunamadı.' };
      }
      const output = this.execute('git clean -fdx' as CommandString);
      return { output: output || 'Repository is already clean.' };
    } catch (error) {
      logger.error({ error }, 'Git temizleme hatasi');
      return { output: 'Hata: Git temizliği yapılamadı.' };
    }
  }

  /**
   * Repo durumunu (branch, changes) özetler.
   */
  async getStatus(): Promise<string> {
    try {
      if (!this.isInsideRepo()) {
        return 'Not a git repo';
      }
      return this.execute('git status -s' as CommandString).trim() || 'Clean';
    } catch (error) {
      return 'Hata: Durum alınamadı.';
    }
  }
}
