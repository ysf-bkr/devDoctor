import { logger } from '../../core/utils/index.js';
import fs from 'fs-extra';
import { glob } from 'glob';
import { AbsolutePath } from '../../core/types.js';

export interface SecurityLeak {
  file: string;
  type: string;
  line: number;
}

interface LeakRule {
  name: string;
  regex: RegExp;
  /** Belirtilirse satır bu bağlamı da içermek zorunda (yanlış pozitifleri önler). */
  context?: RegExp;
}

export class SecurityService {
  private async findMatches(pattern: string): Promise<string[]> {
    return await glob(pattern, { absolute: true });
  }
  private async findDotFiles(pattern: string): Promise<string[]> {
    return await glob(pattern, { absolute: true, dot: true });
  }
  private async readFile(path: string, encoding: BufferEncoding = 'utf8'): Promise<string> {
    return await fs.readFile(path, encoding);
  }
  private readonly rules: LeakRule[] = [
    { name: 'AWS Access Key', regex: /AKIA[0-9A-Z]{16}/g },
    {
      name: 'AWS Secret Key',
      regex: /([0-9a-zA-Z/+]{40})/g,
      context: /(?:aws_secret_access_key|AWS_SECRET_ACCESS_KEY)\s*[:=]/,
    },
    { name: 'Stripe API Key', regex: /sk_live_[0-9a-zA-Z]{24}/g },
    { name: 'Google API Key', regex: /AIza[0-9A-Za-z\-_]{35}/g },
    { name: 'Private Key', regex: /-----BEGIN (?:RSA|EC|DSA|OPENSSH) PRIVATE KEY-----/g },
    { name: 'GitHub Token (classic)', regex: /ghp_[a-zA-Z0-9]{36}/g },
    { name: 'GitHub Token (fine-grained)', regex: /github_pat_[a-zA-Z0-9_]{20,}/g },
    { name: 'OpenAI API Key', regex: /sk-[a-zA-Z0-9]{20,}/g },
  ];


  /**
   * Belirtilen dizindeki dosyaları sızıntılara karşı tarar.
   * Nokta dosyaları (.env, .env.local ...) açıkça dahil edilir.
   */
  async scanForLeaks(basePath: string): Promise<SecurityLeak[]> {
    const leaks: SecurityLeak[] = [];
    try {
      const pattern = `${basePath}/**/*.{js,jsx,ts,tsx,mjs,cjs,py,env,json,yml,yaml,xml,txt,sh}`;
      const [normalFiles, dotFiles] = await Promise.all([
        this.findMatches(pattern),
        this.findDotFiles(`${basePath}/**/.env*`),
      ]);

      const files = [...new Set([...normalFiles, ...dotFiles])].filter(
        file => !file.includes('node_modules') && !file.includes('dist') && !file.includes('/.git/')
      );

      const seen = new Set<string>();

      for (const file of files) {
        const content = await this.readFile(file as AbsolutePath);
        const lines = content.split('\n');

        lines.forEach((line, index) => {
          for (const rule of this.rules) {
            if (rule.context && !rule.context.test(line)) continue;

            rule.regex.lastIndex = 0;
            if (rule.regex.test(line)) {
              const key = `${file}:${index + 1}:${rule.name}`;
              if (!seen.has(key)) {
                seen.add(key);
                leaks.push({ file, type: rule.name, line: index + 1 });
              }
              rule.regex.lastIndex = 0;
            }
          }
        });
      }

      return leaks;
    } catch (error) {
      logger.error({ basePath, error }, 'Guvenlik tarama hatasi');
      return leaks;
    }
  }
}
