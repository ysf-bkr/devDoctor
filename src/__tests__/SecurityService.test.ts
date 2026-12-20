import { describe, it, expect, vi, beforeEach } from 'vitest';
import { SecurityService } from '../../src/modules/clean/SecurityService.js';

describe('SecurityService', () => {
  let service: SecurityService;

  beforeEach(() => {
    service = new SecurityService();
  });

  it('.env dosyasını tarar ve rastgele 40 karakterli hash yanlış pozitif saymaz', async () => {
    const findMatchesSpy = vi.spyOn(service as any, 'findMatches').mockResolvedValue(['/proj/src/config.ts']);
    const findDotFilesSpy = vi.spyOn(service as any, 'findDotFiles').mockResolvedValue(['/proj/.env']);
    vi.spyOn(service as any, 'readFile').mockImplementation(async (file: string) => {
      if (file === '/proj/.env') {
        return `AWS_SECRET_ACCESS_KEY=${'A'.repeat(40)}`;
      }
      return `const someHash = "${'x'.repeat(40)}";`;
    });

    const leaks = await service.scanForLeaks('/proj');

    expect(findDotFilesSpy).toHaveBeenCalledWith('/proj/**/.env*');
    expect(leaks).toHaveLength(1);
    expect(leaks[0]).toMatchObject({ type: 'AWS Secret Key', line: 1 });
    expect(leaks[0]?.file).toBe('/proj/.env');
  });
});
