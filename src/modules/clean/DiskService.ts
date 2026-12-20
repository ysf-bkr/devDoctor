import path from 'path';
import fs from 'fs-extra';
import { glob } from 'glob';
import { execSync } from 'child_process';
import os from 'os';
import { logger } from '../../core/utils/index.js';
import { AbsolutePath, CommandString } from '../../core/types.js';

export class DiskService {
  private async stat(path: string): Promise<import('fs').Stats> {
    return await fs.stat(path);
  }
  private async readdir(path: string): Promise<string[]> {
    return await fs.readdir(path);
  }
  private async remove(path: string): Promise<void> {
    await fs.remove(path);
  }
  private async findMatches(pattern: string): Promise<string[]> {
    return await glob(pattern, { absolute: true });
  }
  private execute(command: string, options: { stdio?: 'ignore' | 'inherit' | 'pipe' } = {}): string {
    return execSync(command, {
      encoding: 'utf8',
      ...(options.stdio ? { stdio: options.stdio } : {}),
    });
  }

  /**
   * Uygulamanın root yetkisiyle çalışıp çalışmadığını kontrol eder.
   */
  isRoot(): boolean {
    try {
      if (os.platform() === 'win32') {
        // Windows'ta yetki kontrolü için alternatif bir komut
        try {
          this.execute('fltmc' as CommandString);
          return true;
        } catch {
          return false;
        }
      }
      return process.getuid?.() === 0;
    } catch {
      return false;
    }
  }

  /**
   * macOS ve Linux için hızlı boyut hesaplama (du komutu kullanılır)
   */
  private async getFastSize(targetPath: string): Promise<number | null> {
    if (os.platform() === 'win32') return null;
    
    try {
      const output = await this.execute(`du -sk "${targetPath}"` as CommandString);
      const match = output.split('\t')[0];
      if (match) {
        return parseInt(match, 10) * 1024; // KB to Bytes
      }
      return null;
    } catch {
      return null;
    }
  }

  /**
   * Verilen yolun boyutunu hesaplar. Önce hızlı yöntemi dener.
   */
  async calculateSize(targetPath: string): Promise<number> {
    try {
      const fastSize = await this.getFastSize(targetPath);
      if (fastSize !== null) return fastSize;

      const files = await this.findMatches(targetPath);
      const sizes = await Promise.all(
        files.map(file => this.getItemSize(file as AbsolutePath))
      );
      return sizes.reduce((acc, curr) => acc + curr, 0);
    } catch (error) {
      logger.error({ targetPath, error }, 'Dizin boyutu hesaplanırken hata oluştu');
      return 0;
    }
  }

  private async getItemSize(itemPath: AbsolutePath): Promise<number> {
    try {
      const stats = await this.stat(itemPath);
      if (stats.isDirectory()) {
        return await this.getDirSize(itemPath);
      }
      return stats.size;
    } catch (err) {
      logger.debug({ path: itemPath, err }, 'Öğe boyutu okunamadı');
      return 0;
    }
  }

  private async getDirSize(dirPath: AbsolutePath): Promise<number> {
    const files = await this.readdir(dirPath);
    const sizes = await Promise.all(
      files.map(file => {
        const fullPath = path.join(dirPath, file) as AbsolutePath;
        return this.getItemSize(fullPath);
      })
    );
    return sizes.reduce((acc, curr) => acc + curr, 0);
  }

  /**
   * Seçilen yolları güvenli bir şekilde temizler.
   * dryRun modu eklenmiştir.
   */
  async cleanPaths(paths: string[], options: { dryRun?: boolean } = {}) {
    let skippedSize = 0;
    let skippedCount = 0;
    let cleanedSize = 0;
    const skippedReasons: string[] = [];
    const currentWorkingDir = process.cwd();

    for (const pattern of paths) {
      try {
        const matches = await this.findMatches(pattern);
        
        const results = await Promise.all(
          matches.map(async (match) => {
            if (this.isProtected(match, currentWorkingDir)) {
              return { success: false, size: 0, protected: true, reason: 'Kritik dizin koruması (Self-clean protection)' };
            }

            if (options.dryRun) {
              return { success: true, size: await this.getReportSize(match), dryRun: true };
            }

            return await this.removeItem(match as AbsolutePath);
          })
        );

        for (const res of results) {
          if (res.success) {
            cleanedSize += res.size;
          } else {
            skippedCount++;
            skippedSize += res.size;
            if (res.reason) skippedReasons.push(res.reason);
          }
        }
      } catch (error) {
        logger.error({ pattern, error }, 'Desen temizlenirken hata oluştu');
      }
    }

    return { skippedSize, skippedCount, cleanedSize, skippedReasons };
  }

  /**
   * Raporlanacak boyutu hesaplar. Dizinler için fs.stat sadece dizin girdisini
   * verdiğinden recursive ölçüm kullanılır; aksi halde temizlenen alan yanlış çıkar.
   */
  private async getReportSize(itemPath: string): Promise<number> {
    const stats = await this.stat(itemPath).catch(() => null);
    if (!stats) return 0;
    return stats.isDirectory() ? await this.calculateSize(itemPath) : stats.size;
  }

  private isProtected(match: string, cwd: string): boolean {
    // Kaynak kod, kimlik bilgileri ve sürüm geçmişi asla temizlik hedefi olamaz.
    const protectedNames = new Set([
      '.env', '.git', '.ssh', '.gnupg', '.npmrc', '.zshrc', '.bashrc', 'src',
    ]);
    const segments = match.split(path.sep);
    if (segments.some(segment => protectedNames.has(segment))) {
      logger.warn({ match }, 'Korumalı dosya/dizin, atlanıyor');
      return true;
    }

    const appDirName = path.basename(cwd).toLowerCase().replace(/[-_]/g, '');
    if (match === cwd || (appDirName.includes('devdoctor') && match.startsWith(cwd + path.sep))) {
      logger.warn({ match }, 'Uygulama dizini koruması tetiklendi, atlanıyor');
      return true;
    }

    return false;
  }

  private async removeItem(itemPath: AbsolutePath): Promise<{ success: boolean; size: number; reason?: string }> {
    try {
      const size = await this.getReportSize(itemPath);
      await this.remove(itemPath);
      return { success: true, size };
    } catch (err: any) {
      const size = await this.getReportSize(itemPath).catch(() => 0);
      const isMac = os.platform() === 'darwin';
      
      let reason = 'Bilinmeyen hata';
      if (err.code === 'EACCES' || err.code === 'EPERM') {
        reason = isMac 
          ? 'Erişim Engellendi (Full Disk Access yetkisi gerekebilir. Sistem Ayarları > Gizlilik > Tam Disk Erişimi yolundan terminale izin verin.)' 
          : 'Erişim Engellendi (Dosya başka bir program tarafından kullanılıyor veya yönetici yetkisi gerekiyor.)';
      } else if (err.code === 'EBUSY') {
        reason = 'Dosya meşgul (Şu an başka bir uygulama tarafından kullanıldığı için silinemedi.)';
      } else if (err.code === 'ENOENT') {
        reason = 'Dosya bulunamadı (Tarama sonrası silinmiş veya taşınmış olabilir.)';
      }

      logger.warn({ path: itemPath, err, reason }, 'Dosya silinemedi');
      return { success: false, size, reason };
    }
  }

  /**
   * Belirtilen dizinde node_modules klasörlerini derinlemesine arar.
   */
  async scanStaleProjects(basePath: string): Promise<Array<{ path: string; size: number; lastModified: Date; projectName: string }>> {
    try {
      const pattern = path.join(basePath, '**/node_modules');
      const allMatches = await this.findMatches(pattern);
      
      // Filtreleme: İç içe geçmiş node_modules'ları ve gizli dizinleri ele
      const filteredMatches = allMatches.filter(match => {
        const parts = match.split(path.sep);
        const nodeModulesCount = parts.filter(p => p === 'node_modules').length;
        return nodeModulesCount === 1 && !parts.some(p => p.startsWith('.') && p !== '.');
      });

      const results = await Promise.all(
        filteredMatches.map(async (match) => {
          const projectPath = path.dirname(match);
          const stats = await this.stat(projectPath).catch(() => null);
          const size = await this.calculateSize(match);
          
          return {
            path: match,
            size,
            lastModified: stats?.mtime || new Date(),
            projectName: path.basename(projectPath)
          };
        })
      );

      // "Stale" = en eski/en az dokunulan önce gelsin.
      return results.sort((a, b) => a.lastModified.getTime() - b.lastModified.getTime());
    } catch (error) {
      logger.error({ basePath, error }, 'Derin tarama sirasinda hata olustu');
      return [];
    }
  }

  formatSize(bytes: number): string {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }
}
