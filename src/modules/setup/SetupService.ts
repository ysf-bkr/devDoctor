import os from 'os';
import { exec, execSync } from 'child_process';
import { promisify } from 'util';
import { isTR } from '../../config/index.js';
import { CommandString } from '../../core/types.js';
import { PackageManagerService, PackageManagerName } from '../../core/PackageManagerService.js';

const execAsyncRaw = promisify(exec);

type Platform = 'darwin' | 'win32' | 'linux';

interface Tool {
  name: string;
  checkCmd: string;
  installCmd: Partial<Record<Platform, string>>;
  uninstallCmd: Partial<Record<Platform, string>>;
  /** Global paket olarak kurulur; komut tespit edilen paket yöneticisine göre üretilir. */
  packageName?: string;
}

export interface ToolStatus {
  name: string;
  isInstalled: boolean;
  installCmd: string;
  uninstallCmd: string;
}

export class SetupService {
  constructor(private readonly packageManagerService = new PackageManagerService()) {}

  private execute(command: string, options: { stdio?: 'ignore' | 'inherit' | 'pipe' } = {}): string {
    return execSync(command, {
      encoding: 'utf8',
      ...(options.stdio ? { stdio: options.stdio } : {}),
    });
  }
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

  /**
   * Global CLI paketini tespit edilen paket yöneticisiyle kurar/kaldırır.
   * npm kurulu olmasa da pnpm/yarn/bun ile çalışır.
   */
  private globalPackageCommand(pm: PackageManagerName, packageName: string, action: 'install' | 'uninstall'): string {
    switch (pm) {
      case 'pnpm':
        return action === 'install' ? `pnpm add -g ${packageName}` : `pnpm remove -g ${packageName}`;
      case 'yarn':
        return action === 'install' ? `yarn global add ${packageName}` : `yarn global remove ${packageName}`;
      case 'bun':
        return action === 'install' ? `bun add -g ${packageName}` : `bun remove -g ${packageName}`;
      default:
        return action === 'install' ? `npm install -g ${packageName}` : `npm uninstall -g ${packageName}`;
    }
  }

  /**
   * Platforma uygun komutu döndürür; yoksa kullanıcıya yönlendirici "info:" mesajı verir.
   */
  private resolveCommand(tool: Tool, platform: Platform, kind: 'install' | 'uninstall'): string {
    const map = kind === 'install' ? tool.installCmd : tool.uninstallCmd;
    const cmd = map[platform];
    if (cmd) return cmd;

    const tr = isTR();
    const darwinOnly = 'darwin' in map && !('win32' in map) && !('linux' in map);
    if (darwinOnly) {
      return tr
        ? `info:${tool.name} yalnızca macOS'ta destekleniyor.`
        : `info:${tool.name} is only supported on macOS.`;
    }
    return tr
      ? `info:${tool.name} için bu platformda otomatik komut yok; manuel kurun/kaldırın.`
      : `info:No automatic command for ${tool.name} on this platform; install/remove manually.`;
  }

  // Sistemde kontrol edilecek araçların listesi
  private readonly tools: Tool[] = [
    {
      name: 'Git',
      checkCmd: 'git --version',
      installCmd: {
        darwin: 'brew install git',
        win32: 'winget install --id Git.Git',
        linux: 'sudo apt install git',
      },
      uninstallCmd: {
        darwin: 'brew uninstall git',
        win32: 'winget uninstall --id Git.Git',
        linux: 'sudo apt remove git',
      },
    },
    {
      name: 'Node.js',
      checkCmd: 'node --version',
      installCmd: {
        darwin: 'brew install node',
        win32: 'winget install --id OpenJS.NodeJS',
        linux: 'sudo apt install nodejs',
      },
      uninstallCmd: {
        darwin: 'brew uninstall node',
        win32: 'winget uninstall --id OpenJS.NodeJS',
        linux: 'sudo apt remove nodejs',
      },
    },
    {
      name: 'pnpm',
      checkCmd: 'pnpm --version',
      installCmd: {
        darwin: 'brew install pnpm',
        win32: 'winget install --id pnpm.pnpm',
        linux: 'curl -fsSL https://get.pnpm.io/install.sh | sh -',
      },
      uninstallCmd: {
        darwin: 'brew uninstall pnpm',
        win32: 'winget uninstall --id pnpm.pnpm',
        linux: 'corepack disable pnpm',
      },
    },
    {
      name: 'Yarn',
      checkCmd: 'yarn --version',
      installCmd: {
        darwin: 'brew install yarn',
        win32: 'winget install --id Yarn.Yarn',
        linux: 'corepack enable yarn',
      },
      uninstallCmd: {
        darwin: 'brew uninstall yarn',
        win32: 'winget uninstall --id Yarn.Yarn',
        linux: 'corepack disable yarn',
      },
    },
    {
      name: 'Bun',
      checkCmd: 'bun --version',
      installCmd: {
        darwin: 'curl -fsSL https://bun.sh/install | bash',
        linux: 'curl -fsSL https://bun.sh/install | bash',
        win32: 'powershell -c "irm bun.sh/install.ps1 | iex"',
      },
      uninstallCmd: {},
    },
    {
      name: 'TypeScript',
      checkCmd: 'tsc --version',
      installCmd: {},
      uninstallCmd: {},
      packageName: 'typescript',
    },
    {
      name: 'Homebrew',
      checkCmd: 'brew --version',
      installCmd: {
        darwin: '/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"',
      },
      uninstallCmd: {},
    },
    {
      name: 'Xcode Command Line Tools',
      checkCmd: 'xcode-select -p',
      installCmd: {
        darwin: 'xcode-select --install',
      },
      uninstallCmd: {},
    },
    {
      name: 'CocoaPods',
      checkCmd: 'pod --version',
      installCmd: {
        darwin: 'brew install cocoapods',
      },
      uninstallCmd: {
        darwin: 'brew uninstall cocoapods',
      },
    },
    {
      name: 'Python',
      checkCmd: 'python3 --version',
      installCmd: {
        darwin: 'brew install python',
        win32: 'winget install --id Python.Python.3.12',
        linux: 'sudo apt install python3 python3-pip',
      },
      uninstallCmd: {
        darwin: 'brew uninstall python',
        win32: 'winget uninstall --id Python.Python.3.12',
      },
    },
    {
      name: 'Go',
      checkCmd: 'go version',
      installCmd: {
        darwin: 'brew install go',
        win32: 'winget install --id GoLang.Go',
        linux: 'sudo apt install golang-go',
      },
      uninstallCmd: {
        darwin: 'brew uninstall go',
        win32: 'winget uninstall --id GoLang.Go',
        linux: 'sudo apt remove golang-go',
      },
    },
    {
      name: 'Rust (rustup)',
      checkCmd: 'rustc --version',
      installCmd: {
        darwin: 'curl --proto "=https" --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y',
        linux: 'curl --proto "=https" --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y',
        win32: 'winget install --id Rustlang.Rustup',
      },
      uninstallCmd: {
        darwin: 'rustup self uninstall',
        linux: 'rustup self uninstall',
        win32: 'winget uninstall --id Rustlang.Rustup',
      },
    },
    {
      name: 'JDK (Java)',
      checkCmd: 'java -version',
      installCmd: {
        darwin: 'brew install --cask zulu@17',
        win32: 'winget install --id Oracle.JDK.17',
        linux: 'sudo apt install default-jdk',
      },
      uninstallCmd: {
        darwin: 'brew uninstall --cask zulu@17',
        win32: 'winget uninstall --id Oracle.JDK.17',
        linux: 'sudo apt remove default-jdk',
      },
    },
    {
      name: 'Android Studio',
      checkCmd: os.platform() === 'darwin' ? 'ls /Applications/Android\ Studio.app' : (os.platform() === 'win32' ? 'where studio64.exe' : 'which android-studio'),
      installCmd: {
        darwin: 'brew install --cask android-studio',
        win32: 'winget install --id Google.AndroidStudio',
        linux: 'sudo snap install android-studio --classic',
      },
      uninstallCmd: {
        darwin: 'brew uninstall --cask android-studio',
        win32: 'winget uninstall --id Google.AndroidStudio',
        linux: 'sudo snap remove android-studio',
      },
    },
    {
      name: 'React Native CLI',
      checkCmd: 'react-native --version',
      installCmd: {},
      uninstallCmd: {},
      packageName: 'react-native-cli',
    },
    {
      name: 'Expo CLI',
      checkCmd: 'expo --version',
      installCmd: {},
      uninstallCmd: {},
      packageName: 'expo-cli',
    },
    {
      name: 'ADB (Android Debug Bridge)',
      checkCmd: 'adb --version',
      installCmd: {
        darwin: 'brew install --cask android-platform-tools',
        win32: 'winget install --id Google.AndroidSDKPlatformTools',
        linux: 'sudo apt install android-sdk-platform-tools',
      },
      uninstallCmd: {
        darwin: 'brew uninstall --cask android-platform-tools',
        win32: 'winget uninstall --id Google.AndroidSDKPlatformTools',
        linux: 'sudo apt remove android-sdk-platform-tools',
      },
    },
    {
      name: 'Watchman',
      checkCmd: 'watchman --version',
      installCmd: {
        darwin: 'brew install watchman',
      },
      uninstallCmd: {
        darwin: 'brew uninstall watchman',
      },
    },
    {
      name: 'Docker',
      checkCmd: 'docker --version',
      installCmd: {
        darwin: 'brew install --cask docker',
        win32: 'winget install --id Docker.DockerDesktop',
        linux: 'sudo apt install docker.io',
      },
      uninstallCmd: {
        darwin: 'brew uninstall --cask docker',
        win32: 'winget uninstall --id Docker.DockerDesktop',
        linux: 'sudo apt remove docker.io',
      },
    },
    {
      name: 'PostgreSQL',
      checkCmd: 'psql --version',
      installCmd: {
        darwin: 'brew install postgresql@16',
        win32: 'winget install --id PostgreSQL.PostgreSQL.16',
        linux: 'sudo apt install postgresql',
      },
      uninstallCmd: {
        darwin: 'brew uninstall postgresql@16',
        win32: 'winget uninstall --id PostgreSQL.PostgreSQL.16',
        linux: 'sudo apt remove postgresql',
      },
    },
    {
      name: 'Redis',
      checkCmd: 'redis-cli --version',
      installCmd: {
        darwin: 'brew install redis',
        linux: 'sudo apt install redis-server',
      },
      uninstallCmd: {
        darwin: 'brew uninstall redis',
        linux: 'sudo apt remove redis-server',
      },
    },
    {
      name: 'MongoDB',
      checkCmd: 'mongosh --version',
      installCmd: {
        darwin: 'brew tap mongodb/brew && brew install mongodb-community',
        win32: 'winget install --id MongoDB.Server',
      },
      uninstallCmd: {
        darwin: 'brew uninstall mongodb-community',
        win32: 'winget uninstall --id MongoDB.Server',
      },
    },
    {
      name: 'Nginx',
      checkCmd: 'nginx -v',
      installCmd: {
        darwin: 'brew install nginx',
        linux: 'sudo apt install nginx',
      },
      uninstallCmd: {
        darwin: 'brew uninstall nginx',
        linux: 'sudo apt remove nginx',
      },
    },
    {
      name: 'GitHub CLI',
      checkCmd: 'gh --version',
      installCmd: {
        darwin: 'brew install gh',
        win32: 'winget install --id GitHub.cli',
        linux: 'sudo apt install gh',
      },
      uninstallCmd: {
        darwin: 'brew uninstall gh',
        win32: 'winget uninstall --id GitHub.cli',
        linux: 'sudo apt remove gh',
      },
    },
    {
      name: 'jq',
      checkCmd: 'jq --version',
      installCmd: {
        darwin: 'brew install jq',
        win32: 'winget install --id jqlang.jq',
        linux: 'sudo apt install jq',
      },
      uninstallCmd: {
        darwin: 'brew uninstall jq',
        win32: 'winget uninstall --id jqlang.jq',
        linux: 'sudo apt remove jq',
      },
    },
    {
      name: 'VS Code',
      checkCmd: 'code --version',
      installCmd: {
        darwin: 'brew install --cask visual-studio-code',
        win32: 'winget install --id Microsoft.VisualStudioCode',
        linux: 'sudo snap install --classic code',
      },
      uninstallCmd: {
        darwin: 'brew uninstall --cask visual-studio-code',
        win32: 'winget uninstall --id Microsoft.VisualStudioCode',
        linux: 'sudo snap remove code',
      },
    },
  ];

  // Tüm araçların ve çevresel değişkenlerin durumunu kontrol eder
  async checkTools(): Promise<ToolStatus[]> {
    const platform = os.platform() as Platform;
    const tr = isTR();
    const pm = await this.packageManagerService.detect();

    const results: ToolStatus[] = this.tools.map(tool => this.checkSingleTool(tool, platform, pm.name));

    this.addEnvChecks(results, tr);
    this.addEmulatorChecks(results, tr);

    return results;
  }

  /**
   * Belirli bir komutu güvenli bir şekilde çalıştırır.
   */
  async executeCommand(cmd: string): Promise<void> {
    let finalCmd = cmd;

    // Sudo ile çalışıyorsak brew komutlarını orijinal kullanıcı ile çalıştır.
    // Kullanıcı adı kabuk metinine girdiği için sıkı doğrulama şart.
    const sudoUser = process.env.SUDO_USER;
    if (sudoUser && /^[A-Za-z0-9_.-]+$/.test(sudoUser) && finalCmd.startsWith('brew')) {
      finalCmd = `sudo -u ${sudoUser} ${finalCmd}`;
    }

    await this.executeAsync(finalCmd as CommandString);
  }

  private checkSingleTool(tool: Tool, platform: Platform, pmName: PackageManagerName): ToolStatus {
    const isInstalled = this.isInstalled(tool.checkCmd);

    const installCmd = tool.packageName
      ? this.globalPackageCommand(pmName, tool.packageName, 'install')
      : this.resolveCommand(tool, platform, 'install');
    const uninstallCmd = tool.packageName
      ? this.globalPackageCommand(pmName, tool.packageName, 'uninstall')
      : this.resolveCommand(tool, platform, 'uninstall');

    return {
      name: tool.name,
      isInstalled,
      installCmd,
      uninstallCmd,
    };
  }

  private addEnvChecks(results: ToolStatus[], tr: boolean): void {
    const androidHome = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT;
    const platform = os.platform();
    
    let autoFixCmd = '';
    const sudoUser = process.env.SUDO_USER;
    let userHome = os.homedir();

    if (sudoUser) {
      if (platform === 'darwin') {
        userHome = `/Users/${sudoUser}`;
      } else if (platform === 'linux') {
        userHome = `/home/${sudoUser}`;
      }
    }

    if (platform === 'darwin') {
      autoFixCmd = `FOUND_PATH=""; for p in "${userHome}/Library/Android/sdk" "/Library/Android/sdk" "${userHome}/Library/Android/Sdk"; do if [ -d "$p" ]; then FOUND_PATH="$p"; break; fi; done; if [ -z "$FOUND_PATH" ]; then FOUND_PATH=$(mdfind "kMDItemFSName == 'platform-tools'" | head -n 1 | sed 's/\\/platform-tools//'); fi; if [ -n "$FOUND_PATH" ] && [ -d "$FOUND_PATH" ]; then echo "\\nexport ANDROID_HOME=\\"$FOUND_PATH\\"" >> ${userHome}/.zshrc; echo "export PATH=\\"\\$PATH:\\$ANDROID_HOME/tools:\\$ANDROID_HOME/platform-tools\\"" >> ${userHome}/.zshrc; [ -n "$sudoUser" ] && chown $sudoUser ${userHome}/.zshrc; echo "Success"; else echo "SDK not found"; exit 1; fi`;
    } else if (platform === 'linux') {
      autoFixCmd = `export SDK_PATH="${userHome}/Android/Sdk"; if [ -d "$SDK_PATH" ]; then echo "\\nexport ANDROID_HOME=\\"$SDK_PATH\\"" >> ${userHome}/.bashrc; echo "export PATH=\\"\\$PATH:\\$ANDROID_HOME/tools:\\$ANDROID_HOME/platform-tools\\"" >> ${userHome}/.bashrc; echo "Success"; else echo "SDK not found"; exit 1; fi`;
    } else if (platform === 'win32') {
      autoFixCmd = `powershell -Command "$p = Join-Path $env:LOCALAPPDATA 'Android\\Sdk'; if (Test-Path $p) { [Environment]::SetEnvironmentVariable('ANDROID_HOME', $p, 'User'); $oldPath = [Environment]::GetEnvironmentVariable('Path', 'User'); if ($oldPath -notlike '*$p*') { [Environment]::SetEnvironmentVariable('Path', $oldPath + ';' + (Join-Path $p 'platform-tools'), 'User') }; echo 'Success' } else { throw 'SDK not found' }"`;
    }

    results.push({
      name: 'ANDROID_HOME',
      isInstalled: !!androidHome,
      installCmd: autoFixCmd || (tr ? 'info:Manuel olarak PATH ekleyin.' : 'info:Add PATH manually.'),
      uninstallCmd: tr 
        ? 'info:Ortam değişkenini .zshrc/.bashrc dosyasından manuel olarak kaldırın.' 
        : 'info:Remove the environment variable manually from .zshrc/.bashrc.',
    });
  }

  private addEmulatorChecks(results: ToolStatus[], tr: boolean): void {
    const platform = os.platform();
    let createAvdCmd = '';
    
    if (platform === 'darwin' || platform === 'linux') {
      createAvdCmd = 'sdkmanager "system-images;android-33;google_apis;arm64-v8a" && echo "no" | avdmanager create avd -n DevDoctor_AVD -k "system-images;android-33;google_apis;arm64-v8a" --force';
    }

    try {
      const checkCmd = platform === 'win32' ? 'emulator -version' : 'which emulator';
      const isEmulatorInstalled = this.isInstalled(checkCmd);
      
      let hasEmulators = false;
      if (isEmulatorInstalled) {
        try {
          const emulators = this.execute('emulator -list-avds' as CommandString, { stdio: 'ignore' });
          hasEmulators = emulators.trim().length > 0;
        } catch {
          hasEmulators = false;
        }
      }

      results.push({
        name: tr ? 'Android Emülatör' : 'Android Emulator',
        isInstalled: hasEmulators,
        installCmd: createAvdCmd || (tr ? 'info:Manuel emülatör oluşturun.' : 'info:Create emulator manually.'),
        uninstallCmd: 'info:N/A',
      });
    } catch (error) {
      results.push({
        name: tr ? 'Android Emülatör' : 'Android Emulator',
        isInstalled: false,
        installCmd: createAvdCmd || (tr ? 'info:Manuel emülatör oluşturun.' : 'info:Create emulator manually.'),
        uninstallCmd: 'info:N/A',
      });
    }
  }
}
