import { describe, it, expect, vi, beforeEach } from 'vitest';
import { DockerService } from '../../src/modules/doctors/DockerService.js';

describe('DockerService', () => {
  let service: DockerService;

  beforeEach(() => {
    service = new DockerService();
  });

  it('checkStatus returns isRunning: true if docker is installed and running', async () => {
    const isInstalledSpy = vi.spyOn(service as any, 'isInstalled').mockReturnValue(true);
    const executeSpy = vi.spyOn(service as any, 'execute').mockReturnValue('20.10.7');

    const res = await service.checkStatus();
    expect(res).toEqual({ isRunning: true, version: '20.10.7' });
    expect(executeSpy).toHaveBeenCalledWith('docker version --format "{{.Server.Version}}"');
    expect(isInstalledSpy).toHaveBeenCalledWith('docker --version');
  });

  it('checkStatus returns isRunning: false if docker is not installed', async () => {
    vi.spyOn(service as any, 'isInstalled').mockReturnValue(false);

    const res = await service.checkStatus();
    expect(res).toEqual({ isRunning: false });
  });

  it('prune calls execute with correct command', async () => {
    const executeSpy = vi.spyOn(service as any, 'execute').mockReturnValue('pruned');

    const res = await service.prune();
    expect(res).toEqual({ output: 'pruned' });
    expect(executeSpy).toHaveBeenCalledWith('docker system prune -af --volumes');
  });

  it('getLargeImages parses output correctly', async () => {
    const mockOutput = 'repo1|tag1|1GB\nrepo2|tag2|500MB';
    const executeSpy = vi.spyOn(service as any, 'execute').mockReturnValue(mockOutput);

    const res = await service.getLargeImages();
    expect(res).toHaveLength(2);
    expect(res[0]).toEqual({ repository: 'repo1', tag: 'tag1', size: '1GB' });
    expect(res[1]).toEqual({ repository: 'repo2', tag: 'tag2', size: '500MB' });
    expect(executeSpy).toHaveBeenCalledWith('docker images --format "{{.Repository}}|{{.Tag}}|{{.Size}}"');
  });
});
