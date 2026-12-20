import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import os from 'os';
import { SetupService } from '../../src/modules/setup/SetupService.js';

const pnpmPm = {
  name: 'pnpm',
  declared: 'pnpm',
  lockfile: 'pnpm-lock.yaml',
  version: '9.15.9',
  available: true,
};

describe('SetupService', () => {
  let service: SetupService;

  beforeEach(() => {
    service = new SetupService({ detect: async () => pnpmPm } as any);
    vi.spyOn(service as any, 'isInstalled').mockReturnValue(false);
    vi.spyOn(service as any, 'execute').mockReturnValue('');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('global CLI paketlerini npm yerine tespit edilen paket yöneticisiyle kurar', async () => {
    const tools = await service.checkTools();
    const rn = tools.find(tool => tool.name === 'React Native CLI');
    const expo = tools.find(tool => tool.name === 'Expo CLI');
    const ts = tools.find(tool => tool.name === 'TypeScript');

    expect(rn?.installCmd).toBe('pnpm add -g react-native-cli');
    expect(rn?.uninstallCmd).toBe('pnpm remove -g react-native-cli');
    expect(expo?.installCmd).toBe('pnpm add -g expo-cli');
    expect(ts?.installCmd).toBe('pnpm add -g typescript');
  });

  it('yarn/bun tespit edilirse global komutlar ona göre üretilir', async () => {
    const yarnService = new SetupService({ detect: async () => ({ ...pnpmPm, name: 'yarn' }) } as any);
    vi.spyOn(yarnService as any, 'isInstalled').mockReturnValue(false);
    vi.spyOn(yarnService as any, 'execute').mockReturnValue('');

    const tools = await yarnService.checkTools();
    const rn = tools.find(tool => tool.name === 'React Native CLI');
    expect(rn?.installCmd).toBe('yarn global add react-native-cli');
  });

  it('yalnızca macOS destekli araçlar için diğer platformlarda bilgilendirici mesaj döner', async () => {
    vi.spyOn(os, 'platform').mockReturnValue('linux');

    const tools = await service.checkTools();
    const pods = tools.find(tool => tool.name === 'CocoaPods');

    expect(pods?.installCmd.startsWith('info:')).toBe(true);
    expect(pods?.installCmd).toContain('macOS');
  });
});
