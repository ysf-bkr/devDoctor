import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PackageManagerService } from '../../src/core/PackageManagerService.js';

describe('PackageManagerService', () => {
  let service: PackageManagerService;

  beforeEach(() => {
    service = new PackageManagerService();
  });

  it('pnpm lockfile varsa npm kurulu olsa bile pnpm seçilir', async () => {
    vi.spyOn(service as any, 'exists').mockImplementation(async (p: string) => p.endsWith('pnpm-lock.yaml'));
    vi.spyOn(service as any, 'isInstalled').mockImplementation((cmd: string) => cmd.startsWith('pnpm'));
    vi.spyOn(service as any, 'execute').mockReturnValue('9.15.9');

    const info = await service.detect('/proj');

    expect(info.name).toBe('pnpm');
    expect(info.declared).toBe('pnpm');
    expect(info.lockfile).toBe('pnpm-lock.yaml');
    expect(info.available).toBe(true);
  });

  it('npm lockfile var ama npm yoksa kurulu pnpm kullanılır', async () => {
    vi.spyOn(service as any, 'exists').mockImplementation(async (p: string) => p.endsWith('package-lock.json'));
    vi.spyOn(service as any, 'isInstalled').mockImplementation((cmd: string) => cmd.startsWith('pnpm'));
    vi.spyOn(service as any, 'execute').mockReturnValue('9.15.9');

    const info = await service.detect('/proj');

    expect(info.name).toBe('pnpm');
    expect(info.declared).toBe('npm');
    expect(info.available).toBe(true);
  });

  it('hiçbir paket yöneticisi kurulu değilse available false döner', async () => {
    vi.spyOn(service as any, 'exists').mockResolvedValue(false);
    vi.spyOn(service as any, 'isInstalled').mockReturnValue(false);

    const info = await service.detect('/proj');

    expect(info.available).toBe(false);
    expect(info.name).toBe('pnpm');
  });
});
