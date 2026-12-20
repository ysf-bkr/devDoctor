import os from 'os';
import { exec, execSync } from 'child_process';
import { promisify } from 'util';
import { logger } from '../../core/utils/index.js';
import { CommandString } from '../../core/types.js';

const execAsyncRaw = promisify(exec);

export interface UpdateTool {
  name: string;
  checkCmd: string;
  updateCmd: string;
}

export class UpdateService {
  private async executeAsync(command: string): Promise<{ stdout: string; stderr: string }> {
    return await execAsyncRaw(command);
  }
  private isInstalled(command: string): boolean {
    try {
      execSync(command, { stdio: 'ignore' });
      return true;
    } catch {
      return false;
    }
  }
  private readonly tools: UpdateTool[] = [
    { name: 'Homebrew', checkCmd: 'brew --version', updateCmd: 'brew update && brew upgrade' },
    // pnpm-first: npm kurulu olmasa bile kendi kendini güncelleyebilir.
    { name: 'pnpm (Global)', checkCmd: 'pnpm --version', updateCmd: 'pnpm add -g pnpm@latest' },
    { name: 'npm (Global)', checkCmd: 'npm --version', updateCmd: 'npm install -g npm@latest' },
    { name: 'Rust (rustup)', checkCmd: 'rustup --version', updateCmd: 'rustup update' },
    { name: 'Bun', checkCmd: 'bun --version', updateCmd: 'bun upgrade' },
  ];


  /**
   * Sistemde kurulu olan ve güncellenebilir araçları döndürür.
   */
  getAvailableTools(): UpdateTool[] {
    return this.tools.filter(tool => this.isInstalled(tool.checkCmd));
  }

  /**
   * macOS sistem güncellemelerini listeye ekler.
   */
  getSystemUpdate(): UpdateTool | null {
    if (os.platform() === 'darwin') {
      return { name: 'macOS Software Update', checkCmd: 'softwareupdate -l', updateCmd: 'softwareupdate -ia' };
    }
    return null;
  }

  /**
   * Belirli bir aracı günceller.
   */
  async updateTool(tool: UpdateTool): Promise<boolean> {
    try {
      await this.executeAsync(tool.updateCmd as CommandString);
      return true;
    } catch (error) {
      logger.error({ tool: tool.name, error }, 'Guncelleme hatasi');
      return false;
    }
  }
}
