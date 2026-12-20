import os from 'os';
import path from 'path';
import fs from 'fs-extra';
import { exec } from 'child_process';
import { promisify } from 'util';
import { logger } from '../../core/utils/index.js';
import { CommandString, AbsolutePath } from '../../core/types.js';

const execAsyncRaw = promisify(exec);

export interface PerfReport {
  totalTime: number;
  slowCommands: Array<{ cmd: string; time: number }>;
  suggestions: string[];
}

export class PerformanceService {
  private async exists(path: string): Promise<boolean> {
    return await fs.pathExists(path);
  }
  private async readFile(path: string, encoding: BufferEncoding = 'utf8'): Promise<string> {
    return await fs.readFile(path, encoding);
  }
  private async executeAsync(command: string): Promise<{ stdout: string; stderr: string }> {
    return await execAsyncRaw(command);
  }

  /**
   * Terminal açılış hızını analiz eder.
   */
  async analyzeStartup(): Promise<PerfReport> {
    const profilePath = this.getProfilePath();
    const report: PerfReport = { totalTime: 0, slowCommands: [], suggestions: [] };

    if (!profilePath || !(await this.exists(profilePath))) {
      return report;
    }

    try {
      // 1. Toplam süreyi ölç
      const shell = path.basename(process.env.SHELL || 'zsh');
      const start = Date.now();
      await this.executeAsync(`${shell} -i -c "exit"` as CommandString);
      report.totalTime = Date.now() - start;

      // 2. Kritik komutları tara ve ölç
      const content = await this.readFile(profilePath);
      const lines = content.split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#'));

      const commonSlowItems = [
        { pattern: 'nvm.sh', name: 'NVM (Node Version Manager)', suggestion: 'perf_suggestion_nvm' },
        { pattern: 'brew shellenv', name: 'Homebrew Env', suggestion: 'perf_suggestion_brew' },
        { pattern: 'pyenv', name: 'Pyenv', suggestion: '' },
        { pattern: 'rbenv', name: 'Rbenv', suggestion: '' },
        { pattern: 'oh-my-zsh.sh', name: 'Oh My Zsh', suggestion: '' },
      ];

      for (const item of commonSlowItems) {
        const matchedLine = lines.find(l => l.includes(item.pattern));
        if (matchedLine) {
          const time = await this.measureCommand(matchedLine, shell);
          if (time > 50) { // 50ms üstü yavaş kabul edilir
            report.slowCommands.push({ cmd: item.name, time });
            if (item.suggestion) report.suggestions.push(item.suggestion);
          }
        }
      }

      return report;
    } catch (error) {
      logger.error({ error }, 'Terminal analiz hatasi');
      return report;
    }
  }

  private getProfilePath(): AbsolutePath | null {
    const home = os.homedir();
    const shell = process.env.SHELL || '';
    
    if (shell.includes('zsh')) return path.join(home, '.zshrc') as AbsolutePath;
    if (shell.includes('bash')) return path.join(home, '.bashrc') as AbsolutePath;
    
    return null;
  }

  private async measureCommand(line: string, shell: string): Promise<number> {
    // Profil dosyasındaki gerçek satırı izole bir alt kabukta çalıştır.
    const start = Date.now();
    try {
      await this.executeAsync(
        `${shell} -c ${this.shellQuote(line)}` as CommandString
      );
      return Date.now() - start;
    } catch {
      return 0;
    }
  }

  /** Kabuk argümanını güvenli biçimde tek tırnak içine alır. */
  private shellQuote(value: string): string {
    return `'${value.replace(/'/g, "'\\''")}'`;
  }
}
