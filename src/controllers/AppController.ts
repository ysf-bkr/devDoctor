import path from 'path';
import { intro, outro, spinner, select, confirm, multiselect, isCancel } from '@clack/prompts';
import chalk from 'chalk';
import os from 'os';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { getCleanPaths } from '../config/index.js';
import { DiskService, PerformanceService, SecurityService } from '../modules/clean/index.js';
import { SetupService, NetworkService, ConfigService } from '../modules/setup/index.js';
import { ProjectService, GitService, BrowserService, EnvService, DockerService, ProcessService, PluginService, ServiceService, DoctorPlugin } from '../modules/doctors/index.js';
import { UpdateService } from '../modules/update/index.js';
import { t, setLocale, locales, getSystemLocale, isTR, CliOptions, parseCliArgs } from '../config/index.js';
import { logger, UI } from '../core/utils/index.js';

interface PackageInfo {
  version: string;
  author: string;
}

export class AppController {
  private diskService = new DiskService();
  private setupService = new SetupService();
  private projectService = new ProjectService();
  private envService = new EnvService();
  private dockerService = new DockerService();
  private configService = new ConfigService();
  private serviceService = new ServiceService();
  private gitService = new GitService();
  private networkService = new NetworkService();
  private browserService = new BrowserService();
  private updateService = new UpdateService();
  private performanceService = new PerformanceService();
  private securityService = new SecurityService();
  private processService = new ProcessService();
  private pluginService = new PluginService();
  private activePlugin: DoctorPlugin | null = null;
  private pkg: PackageInfo;

  constructor(private readonly options: CliOptions = parseCliArgs()) {
    this.pkg = this.loadPackageJson();
  }

  getVersion(): string {
    return this.pkg.version;
  }

  private loadPackageJson(): PackageInfo {
    try {
      const __dirname = path.dirname(fileURLToPath(import.meta.url));
      // Hem src (tsx) hem de dist (node) çalışma ortamlarını destekle
      const possiblePaths = [
        path.resolve(__dirname, '../../package.json'),
        path.resolve(__dirname, '../../../package.json'),
        path.resolve(process.cwd(), 'package.json'),
        path.resolve(process.cwd(), 'apps/cli/package.json')
      ];

      for (const pkgPath of possiblePaths) {
        try {
          const content = readFileSync(pkgPath, 'utf-8');
          const data = JSON.parse(content);
          if (data.version) {
            return {
              version: data.version,
              author: typeof data.author === 'object' ? data.author.name : (data.author || 'Yusuf BEKAR')
            };
          }
        } catch {
          continue;
        }
      }
      return { version: '0.3.0', author: 'Yusuf BEKAR' };
    } catch {
      return { version: '0.3.0', author: 'Yusuf BEKAR' };
    }
  }

  // Uygulamanın ana giriş akışını yönetir
  async run(): Promise<void> {
    try {
      // Pluginleri yükle
      this.activePlugin = await this.pluginService.loadPlugins();

      let config = await this.configService.load();
      
      // İlk kez çalıştırılıyorsa veya ayar dosyası yoksa dil sor
      if (!config.locale && !this.options.locale) {
        const locale = await this.handleLanguageSelection();
        await this.configService.save({ locale });
        config = await this.configService.load();
      }

      setLocale(this.options.locale ?? config.locale ?? getSystemLocale());

      await this.showIntro();

      while (true) {
        const mode = await this.selectMode();
        
        if (mode === 'EXIT') break;
        if (mode === 'SETUP') await this.handleSetupFlow();
        if (mode === 'CLEAN') await this.handleCleanFlow();
        if (mode === 'DOCTORS') await this.handleDoctorSuite();
        if (mode === 'UPDATE') await this.handleUpdateAll();
      }

      outro(`${chalk.bold.blue('DevDoctor')} ${chalk.dim('➜')} ${chalk.green(t('clean_complete'))} ${chalk.dim(t('author_label', { name: this.pkg.author }))}`);
    } catch (err: any) {
      logger.error({ err }, 'Uygulama calisirken beklenmedik bir hata olustu');
      outro(chalk.red(`Kritik bir hata olustu: ${err?.message || 'Bilinmeyen hata'}`));
      process.exit(1);
    }
  }

  // Kullanıcıya dil seçimi yaptırır - İlk adım
  private async handleLanguageSelection(): Promise<any> {
    const selected = await select({
      message: 'Select language / Dil seçin:',
      options: locales,
      initialValue: getSystemLocale(),
    });

    if (isCancel(selected)) {
      process.exit(0);
    }
    return selected;
  }

  // Hoşgeldin mesajını ve yetki uyarısını gösterir
  private async showIntro(): Promise<void> {
    intro(`${chalk.bold.blue('DevDoctor')} ${chalk.dim(`v${this.pkg.version}`)} ${chalk.dim(t('author_label', { name: this.pkg.author }))}`);

    if (this.activePlugin) {
      UI.info(t('plugin_loaded', { name: this.activePlugin.name }));
    }

    if (!this.diskService.isRoot()) {
      UI.warn(t('sudo_warning'));
      UI.dim(t('sudo_tip') + '\n');
    }

    // Menü açılmadan önce tamamlanır; aksi halde confirm menü üstüne biner.
    await this.checkNpmSpeed();
  }

  // Ana menü seçimini yönetir
  private async selectMode(): Promise<string> {
    const mode = await select({
      message: t('select_categories'),
      options: [
        { value: 'CLEAN', label: `[CLEAN] ${t('summary_title')}` },
        { value: 'SETUP', label: `[SETUP] ${t('setup_menu')}` },
        { value: 'DOCTORS', label: `[DOCTORS] ${t('doc_suite_title')}` },
        { value: 'UPDATE', label: `[UPDATE] ${t('update_all_title')}` },
        { value: 'EXIT', label: `[EXIT] ${t('common_exit')}` },
      ],
    });

    if (isCancel(mode)) {
      process.exit(0);
    }
    return mode as string;
  }

  // Dev Doctors Suite alt menüsünü yönetir
  private async handleDoctorSuite(): Promise<void> {
    const doctor = await select({
      message: t('doc_select'),
      options: [
        { value: 'PROJECT', label: `[PROJECT] ${t('doc_project')}` },
        { value: 'ENV', label: `[ENV] ${t('doc_env')}` },
        { value: 'DOCKER', label: `[DOCKER] ${t('doc_docker')}` },
        { value: 'GIT', label: `[GIT] ${t('doc_git')}` },
        { value: 'PORT', label: `[PORT] ${t('doc_port')}` },
        { value: 'CONFIG', label: `[CONFIG] ${t('doc_config')}` },
        { value: 'SERVICE', label: `[SERVICE] ${t('doc_service')}` },
        { value: 'BROWSER', label: `[BROWSER] ${t('doc_browser')}` },
        { value: 'PERFORMANCE', label: `[PERFORMANCE] ${t('perf_title')}` },
        { value: 'SECURITY', label: `[SECURITY] ${t('sec_title')}` },
        { value: 'GHOST', label: `[GHOST] ${t('ghost_title')}` },
        ...(this.activePlugin?.doctors?.map(d => ({ value: `PLUGIN_${d.name}`, label: `[CUSTOM] ${d.name}` })) || []),
        { value: 'BACK', label: `[BACK] ${t('common_back')}` },
      ],
    });

    if (isCancel(doctor) || doctor === 'BACK') return;

    if (doctor === 'PROJECT') await this.handleProjectDoctor();
    if (doctor === 'ENV') await this.handleEnvDoctor();
    if (doctor === 'DOCKER') await this.handleDockerDoctor();
    if (doctor === 'GIT') await this.handleGitDoctor();
    if (doctor === 'PORT') await this.handlePortDoctor();
    if (doctor === 'CONFIG') await this.handleConfigDoctor();
    if (doctor === 'SERVICE') await this.handleServiceDoctor();
    if (doctor === 'BROWSER') await this.handleBrowserDoctor();
    if (doctor === 'PERFORMANCE') await this.handlePerformanceDoctor();
    if (doctor === 'SECURITY') await this.handleSecurityDoctor();
    if (doctor === 'GHOST') await this.handleGhostDoctor();

    if (doctor.startsWith('PLUGIN_')) {
      const name = doctor.replace('PLUGIN_', '');
      const pluginDoctor = this.activePlugin?.doctors?.find(d => d.name === name);
      if (pluginDoctor) {
        const s = spinner();
        s.start(t('scanning'));
        const res = await pluginDoctor.check();
        s.stop(`${chalk.green(UI.icons.success)} ${t('scan_complete')}`);
        UI.tableRow(pluginDoctor.name, res.details, res.status === 'OK' ? 'green' : (res.status === 'WARN' ? 'yellow' : 'red'));
      }
    }
  }

  // Git Doctor akışı
  private async handleGitDoctor(): Promise<void> {
    if (!this.gitService.isRepo()) {
      UI.error(t('git_no_repo'));
      return;
    }

    const action = await select({
      message: t('doc_git'),
      options: [
        { value: 'STATUS', label: t('doc_git_status') },
        { value: 'CLEAN', label: t('doc_git_clean') },
      ],
    });

    if (isCancel(action)) return;

    const s = spinner();
    if (action === 'STATUS') {
      s.start(t('scanning'));
      const res = await this.gitService.getStatus();
      s.stop(`${chalk.green(UI.icons.success)} ${t('scan_complete')}`);
      UI.dim('\n' + res + '\n');
    } else {
      if (!(await this.confirmAction('Are you sure? This will delete untracked files.'))) return;
      s.start(t('cleaning'));
      const res = await this.gitService.cleanRepo();
      s.stop(`${chalk.green(UI.icons.success)} ${t('clean_complete')}`);
      UI.success(res.output);
    }
  }

  // Port Doctor akışı
  private async handlePortDoctor(): Promise<void> {
    const s = spinner();
    s.start(t('scanning'));
    const ports = await this.networkService.getActivePorts();
    s.stop(`${chalk.green(UI.icons.success)} ${t('scan_complete')}`);

    if (ports.length === 0) {
      UI.warn(t('port_none'));
      return;
    }

    const selected = await multiselect({
      message: t('doc_port_kill'),
      options: ports.map(p => ({
        value: p.pid,
        label: `Port: ${p.port}`,
        hint: `PID: ${p.pid} (${p.process})`
      })),
    });

    if (isCancel(selected) || (selected as string[]).length === 0) return;

    for (const pid of selected as string[]) {
      const success = await this.networkService.killProcess(pid);
      if (success) UI.success(t('port_killed', { pid }));
      else UI.error(t('port_kill_fail', { pid }));
    }
    console.log('');
  }
  
  // NPM hızını kontrol eder. Kullanıcıyı beklenmedik bir confirm ile boğmaz;
  // sadece uyarı ve elle çalıştırılabilecek komutu gösterir.
  private async checkNpmSpeed(): Promise<void> {
    const ping = await this.networkService.pingNpm();

    if (ping > 1000) { // 1 saniyeden uzun sürüyorsa
      UI.warn(t('net_npm_slow', { ms: ping.toString() }));
      UI.dim(t('net_npm_mirror_hint'));
    }
  }

  /** Onay sorularını tek noktadan yönetir; --yes ile otomatik onaylanır. */
  private async confirmAction(message: string, initialValue = true): Promise<boolean> {
    if (this.options.yes) return true;
    const result = await confirm({ message, initialValue });
    return !isCancel(result) && result === true;
  }

  private isDryRun(): boolean {
    return this.options.dryRun || this.configService.get('dryRun');
  }

  // Tüm sistemi güncelleme akışı
  private async handleUpdateAll(): Promise<void> {
    const tools = this.updateService.getAvailableTools();
    const systemUpdate = this.updateService.getSystemUpdate();
    if (systemUpdate) tools.push(systemUpdate);

    if (tools.length === 0) {
      UI.warn(t('update_none'));
      return;
    }

    const selected = await multiselect({
      message: t('update_all_title'),
      options: tools.map(tool => ({
        value: tool,
        label: tool.name,
        hint: tool.updateCmd
      })),
    });

    if (isCancel(selected) || (selected as any[]).length === 0) return;

    for (const tool of selected as any[]) {
      const s = spinner();
      s.start(t('update_running', { tool: tool.name }));
      const success = await this.updateService.updateTool(tool);
      if (success) s.stop(`${chalk.green(UI.icons.success)} ${t('update_success', { tool: tool.name })}`);
      else s.stop(`${chalk.red(UI.icons.error)} ${t('update_fail', { tool: tool.name })}`);
    }
    console.log('');
  }

  // Browser Doctor akışı
  private async handleBrowserDoctor(): Promise<void> {
    if (!(await this.confirmAction(t('setup_repair_confirm')))) return;

    const s = spinner();
    s.start(t('cleaning'));
    const res = await this.browserService.cleanCaches();
    s.stop(`${chalk.green(UI.icons.success)} ${t('clean_complete')}`);

    if (res.cleaned.length > 0) {
      UI.subHeader(t('cleaned_label'));
      res.cleaned.forEach(p => UI.dim(`- ${p}`));
    }
    if (res.failed.length > 0) {
      UI.subHeader(t('failed_label'));
      res.failed.forEach(p => UI.dim(`- ${p}`));
    }
    console.log('');
  }

  // Performance Doctor akışı
  private async handlePerformanceDoctor(): Promise<void> {
    const s = spinner();
    s.start(t('perf_scanning'));
    const report = await this.performanceService.analyzeStartup();
    s.stop(`${chalk.green(UI.icons.success)} ${t('scan_complete')}`);

    UI.header(t('perf_result_title'));
    UI.tableRow(t('perf_total_time'), `${report.totalTime}ms`, report.totalTime > 1000 ? 'yellow' : 'green');
    
    if (report.slowCommands.length > 0) {
      UI.subHeader(t('perf_slow_cmd'));
      report.slowCommands.forEach(c => UI.tableRow(c.cmd, `${c.time}ms`, 'red'));
    }

    if (report.suggestions.length > 0) {
      UI.divider();
      UI.subHeader(t('perf_suggestion'));
      report.suggestions.forEach(s => UI.item(t(s as any), 'blue'));
    }
    UI.divider();
    console.log('');
  }

  // Security Doctor akışı
  private async handleSecurityDoctor(): Promise<void> {
    const s = spinner();
    s.start(t('sec_scanning'));
    const leaks = await this.securityService.scanForLeaks(process.cwd());
    s.stop(`${chalk.green(UI.icons.success)} ${t('scan_complete')}`);

    if (leaks.length === 0) {
      UI.success(t('sec_no_leaks'));
    } else {
      UI.header(t('sec_found'));
      leaks.forEach(l => {
        UI.tableRow(`${l.type} (${path.basename(l.file)}:${l.line})`, 'FOUND', 'red');
      });
      UI.divider();
      UI.warn(t('sec_warning'));
    }
    console.log('');
  }

  // Ghost Process Doctor akışı
  private async handleGhostDoctor(): Promise<void> {
    const s = spinner();
    s.start(t('ghost_scanning'));
    const ghosts = await this.processService.findGhostProcesses();
    s.stop(`${chalk.green(UI.icons.success)} ${t('scan_complete')}`);

    if (ghosts.length === 0) {
      UI.success(t('ghost_no_ghosts'));
    } else {
      UI.header(t('ghost_found'));
      const selected = await multiselect({
        message: t('ghost_kill_confirm'),
        options: ghosts.map(g => ({
          value: g.pid,
          label: `${g.name} (CPU: ${g.cpu}%, MEM: ${g.mem}%)`,
          hint: g.cmd.substring(0, 50) + '...'
        })),
      });

      if (isCancel(selected) || (selected as string[]).length === 0) return;

      for (const pid of selected as string[]) {
        const success = await this.networkService.killProcess(pid);
        if (success) UI.success(t('port_killed', { pid }));
        else UI.error(t('port_kill_fail', { pid }));
      }
    }
    console.log('');
  }

  // Docker Doctor akışı
  private async handleDockerDoctor(): Promise<void> {
    const action = await select({
      message: t('doc_docker'),
      options: [
        { value: 'STATUS', label: t('doc_docker_status') },
        { value: 'CLEAN', label: t('doc_docker_clean') },
        { value: 'IMAGES', label: t('doc_docker_images') },
      ],
    });

    if (isCancel(action)) return;

    const s = spinner();
    s.start(t('scanning'));

    if (action === 'STATUS') {
      const res = await this.dockerService.checkStatus();
      s.stop(`${chalk.green(UI.icons.success)} ${t('scan_complete')}`);
      const status = res.isRunning ? 'RUNNING' : 'STOPPED';
      const color = res.isRunning ? 'green' : 'red';
      UI.tableRow(t('docker_daemon'), `${status} ${res.isRunning ? `(v${res.version})` : ''}`, color);
    } else if (action === 'CLEAN') {
      const res = await this.dockerService.prune();
      s.stop(`${chalk.green(UI.icons.success)} ${t('clean_complete')}`);
      UI.dim('\n' + res.output + '\n');
    } else {
      const images = await this.dockerService.getLargeImages();
      s.stop(`${chalk.green(UI.icons.success)} ${t('scan_complete')}`);
      UI.subHeader(t('docker_large_images'));
      images.forEach(img => UI.tableRow(`${img.repository}:${img.tag}`, img.size, 'dim'));
    }
    console.log('');
  }

  // Config Doctor akışı
  private async handleConfigDoctor(): Promise<void> {
    const action = await select({
      message: t('doc_config'),
      options: [
        { value: 'LIST', label: t('doc_config_list') },
        { value: 'BACKUP', label: t('doc_config_backup') },
      ],
    });

    if (isCancel(action)) return;

    if (action === 'LIST') {
      const configs = await this.configService.listConfigs();
      UI.header(t('config_dotfiles_status'));
      configs.forEach((c: any) => {
        const status = c.exists ? c.size : 'MISSING';
        const color = c.exists ? 'green' : 'red';
        UI.tableRow(c.name, status, color);
      });
      UI.divider();
    } else {
      const s = spinner();
      s.start(t('backup_running'));
      const res = await this.configService.backupConfigs();
      s.stop(`${chalk.green(UI.icons.success)} ${t('backup_complete')}`);
      UI.success(t('config_backup_path', { path: res.path }));
      UI.dim(t('config_backed_up', { files: res.backedUp.join(', ') }));
    }
    console.log('');
  }

  // Service Doctor akışı
  private async handleServiceDoctor(): Promise<void> {
    const s = spinner();
    s.start(t('scanning'));
    const services = await this.serviceService.checkServices();
    s.stop(`${chalk.green(UI.icons.success)} ${t('scan_complete')}`);

    UI.header(t('doc_service_list'));
    services.forEach(svc => {
      const status = svc.isRunning ? 'RUNNING' : 'STOPPED';
      const color = svc.isRunning ? 'green' : 'red';
      const portInfo = svc.port ? ` (Port: ${svc.port})` : '';
      UI.tableRow(svc.name, `${status}${portInfo}`, color);
    });
    UI.divider();
  }

  // Project Doctor akışı
  private async handleProjectDoctor(): Promise<void> {
    const pm = await this.projectService.getPackageManager();
    UI.info(t('pm_detected', {
      name: pm.name,
      detail: pm.version ?? pm.lockfile ?? 'system',
    }));
    if (pm.declared && pm.declared !== pm.name) {
      UI.warn(t('pm_fallback_hint', { declared: pm.declared, name: pm.name }));
    }
    if (!pm.available) {
      UI.error(t('pm_not_available', { name: pm.name }));
      return;
    }

    const action = await select({
      message: t('doc_project'),
      options: [
        { value: 'OUTDATED', label: t('proj_outdated') },
        { value: 'VULNERABILITY', label: t('proj_vulnerabilities') },
      ],
    });

    if (isCancel(action)) return;

    const s = spinner();
    s.start(t('scanning'));
    
    let result;
    if (action === 'OUTDATED') result = await this.projectService.checkOutdated();
    else result = await this.projectService.checkVulnerabilities();

    s.stop(`${chalk.green(UI.icons.success)} ${t('scan_complete')}`);

    UI.header(result.name);
    const color = result.status === 'OK' ? 'green' : 'yellow';
    UI.tableRow('Status', `[${result.status}]`, color);
    UI.tableRow('Details', result.details, 'dim');
    UI.divider();

    if (result.status === 'OUTDATED' || result.status === 'VULNERABLE') {
      const fix = await this.confirmAction(t('setup_repair_confirm'));
      if (fix) {
        s.start(t('setup_repairing', { tool: result.name } as any));
        const res = action === 'OUTDATED' 
          ? await this.projectService.fixOutdated() 
          : await this.projectService.fixVulnerabilities();
        s.stop(`${chalk.green(UI.icons.success)} ${chalk.green('[DONE]')}`);
        UI.dim('\n' + res + '\n');
      }
    }
  }

  // Env Doctor akışı
  private async handleEnvDoctor(): Promise<void> {
    const action = await select({
      message: t('doc_env'),
      options: [
        { value: 'VALIDATE', label: t('env_validate') },
      ],
    });

    if (isCancel(action)) return;

    const s = spinner();
    s.start(t('scanning'));
    const result = await this.envService.validate(process.cwd());
    s.stop(`${chalk.green(UI.icons.success)} ${t('scan_complete')}`);

    if (!result.hasExample) {
      UI.error(t('env_no_example'));
      return;
    }

    if (result.missing.length > 0) {
      UI.subHeader(t('env_missing'));
      result.missing.forEach(key => UI.item(key, 'red'));
      
      const fix = await this.confirmAction(t('setup_repair_confirm'));
      if (fix) {
        s.start(t('setup_repairing', { tool: '.env' } as any));
        const success = await this.envService.fix(process.cwd(), result.missing);
        s.stop(success ? `${chalk.green(UI.icons.success)} [DONE]` : `${chalk.red(UI.icons.error)} [FAIL]`);
      }
    } else {
      UI.success(t('env_all_present'));
    }
    console.log('');
  }

  // Geliştirici ortamı kurulum kontrol akışı
  private async handleSetupFlow(): Promise<void> {
    const s = spinner();
    s.start(t('setup_intro'));
    const tools = await this.setupService.checkTools();
    s.stop(t('scan_complete'));

    this.renderSetupTable(tools);

    const action = await select({
      message: t('select_categories'),
      options: [
        { value: 'INSTALL', label: `[INSTALL] ${isTR() ? 'Yeni Araçları Kur' : 'Install New Tools'}` },
        { value: 'UNINSTALL', label: `[UNINSTALL] ${isTR() ? 'Kurulu Araçları Seçerek Kaldır' : 'Select and Uninstall Tools'}` },
        { value: 'QUICK_FIX', label: chalk.yellow.bold(`[AUTO] ${isTR() ? 'Hepsini Otomatik Onar' : 'Quick Fix (Auto-Optimize)'}`) },
        { value: 'QUICK_UNINSTALL', label: chalk.red.bold(`[AUTO] ${isTR() ? 'Tüm Kurulu Araçları Kaldır' : 'Quick Uninstall (Remove All)'}`) },
        { value: 'BACK', label: t('common_back') },
      ],
    });

    if (isCancel(action) || action === 'BACK') return;

    if (action === 'INSTALL') {
      const missingTools = tools.filter(t => !t.isInstalled);
      if (missingTools.length === 0) {
        UI.success(t('setup_all_ok'));
        return;
      }
      await this.handleToolAction(missingTools, 'INSTALL');
    } else if (action === 'UNINSTALL') {
      const installedTools = tools.filter(t => t.isInstalled);
      if (installedTools.length === 0) {
        UI.warn(isTR() ? 'Kaldırılacak kurulu araç bulunamadı.' : 'No installed tools found to remove.');
        return;
      }
      await this.handleToolAction(installedTools, 'UNINSTALL');
    } else if (action === 'QUICK_FIX') {
      const missingTools = tools.filter(t => !t.isInstalled);
      if (missingTools.length === 0) {
        UI.success(t('setup_all_ok'));
        return;
      }
      await this.handleToolAction(missingTools, 'INSTALL', true);
    } else if (action === 'QUICK_UNINSTALL') {
      const installedTools = tools.filter(t => t.isInstalled);
      if (installedTools.length === 0) {
        UI.warn(isTR() ? 'Kaldırılacak araç bulunamadı.' : 'No tools to uninstall.');
        return;
      }
      await this.handleToolAction(installedTools, 'UNINSTALL', true);
    }
  }

  // Kurulum durumlarını tablo formatında yazdırır
  private renderSetupTable(tools: any[]): void {
    UI.header(t('setup_menu'));

    tools.forEach(tool => {
      const status = tool.isInstalled ? t('setup_installed') : t('setup_missing');
      const color = tool.isInstalled ? 'green' : 'red';
      UI.tableRow(tool.name, status, color);
    });

    UI.divider();
  }

  // Araçların kurulum veya kaldırma işlemini yönetir
  private async handleToolAction(tools: any[], action: 'INSTALL' | 'UNINSTALL', autoConfirm: boolean = false): Promise<void> {
    let selectedTools = tools;

    if (!autoConfirm) {
      const result = await multiselect({
        message: action === 'INSTALL' ? t('setup_action_summary') : (isTR() ? 'Kaldırmak istediğiniz araçları seçin:' : 'Select tools to uninstall:'),
        options: tools.map(tool => ({
          value: tool,
          label: tool.name,
          hint: tool.isInstalled ? `[INSTALLED]` : `[MISSING]`
        })),
      });

      if (isCancel(result) || (result as any[]).length === 0) return;
      selectedTools = result as any[];
    }

    const confirmed = await this.confirmAction(
      action === 'INSTALL' ? t('setup_repair_confirm') : t('setup_uninstall_confirm')
    );

    if (!confirmed) return;

    for (const tool of selectedTools as any[]) {
      const s = spinner();
      const isUninstall = action === 'UNINSTALL';
      const isRepair = action === 'INSTALL' && tool.isInstalled;
      let cmd = isUninstall ? tool.uninstallCmd : tool.installCmd;
      
      const startMsg = isUninstall 
        ? t('setup_uninstalling', { tool: tool.name })
        : (isRepair ? t('setup_repairing', { tool: tool.name }) : t('setup_installing', { tool: tool.name }));
      
      s.start(startMsg);

      // Sudo ile çalışıyorsak brew komutlarını orijinal kullanıcı ile çalıştır
      if (process.env.SUDO_USER && cmd.startsWith('brew')) {
        cmd = `sudo -u ${process.env.SUDO_USER} ${cmd}`;
      }

      // Manuel bilgilendirme veya Otomatik Onarım kontrolü
      if (cmd.startsWith('info:')) {
        const infoMsg = cmd.replace('info:', '');
        s.stop(`${chalk.blue(UI.icons.info)} ${infoMsg}`);
        continue;
      }

      const isAutoFix = cmd.includes('>>') || cmd.includes('avdmanager');
      if (isAutoFix) {
        s.message(t('setup_auto_fix'));
      }
      
      try {
        await this.setupService.executeCommand(cmd);
        
        const successMsg = isUninstall
          ? t('setup_uninstall_success', { tool: tool.name })
          : (isRepair ? t('setup_repair_success', { tool: tool.name }) : (isAutoFix ? t('setup_auto_fix_success') : t('setup_install_success', { tool: tool.name })));
          
        s.stop(`${chalk.green(UI.icons.success)} ${successMsg}`);
      } catch (error) {
        logger.error({ tool: tool.name, action, error }, 'Islem hatasi');
        const errorMsg = isUninstall 
          ? t('setup_uninstall_error', { tool: tool.name }) 
          : (isAutoFix ? t('setup_auto_fix_fail') : t('setup_install_error', { tool: tool.name }));
        s.stop(`${chalk.red(UI.icons.error)} ${errorMsg}`);
      }
    }
    
    console.log('');
  }

  // Temizlik akışını yönetir
  private async handleCleanFlow(): Promise<void> {
    const categories = await multiselect({
      message: t('select_categories'),
      options: this.getCategoryOptions(),
    });

    if (isCancel(categories) || (categories as string[]).length === 0) {
      return;
    }

    const scanResults = await this.performScan(categories as string[]);
    await this.confirmAndExecuteCleanup(scanResults);
    
    // Phase 4: Smart Project Scanner (Deep Scan)
    await this.handleDeepScan();
  }

  // Akıllı Proje Tarayıcı Akışı
  private async handleDeepScan(): Promise<void> {
    const doDeepScan = await this.confirmAction(t('deep_scan_prompt'), false);

    if (!doDeepScan) return;

    const baseDirInput = await select({
      message: t('deep_scan_dir'),
      options: [
        { value: process.cwd(), label: `${t('cat_projects')} (${process.cwd()})` },
        { value: os.homedir(), label: `Home (${os.homedir()})` },
      ],
    });

    if (isCancel(baseDirInput)) return;

    const s = spinner();
    s.start(t('scanning_projects'));
    const projects = await this.diskService.scanStaleProjects(baseDirInput as string);
    s.stop(t('scan_complete'));

    if (projects.length === 0) {
      UI.warn(t('stale_projects_none'));
      return;
    }

    const selectedProjects = await multiselect({
      message: t('stale_projects_found'),
      options: projects.map(p => {
        const days = Math.floor((new Date().getTime() - p.lastModified.getTime()) / (1000 * 60 * 60 * 24));
        return {
          value: p,
          label: p.projectName,
          hint: `${this.diskService.formatSize(p.size)} | ${days} ${t('days_ago')}`
        };
      }),
    });

    if (isCancel(selectedProjects) || (selectedProjects as any[]).length === 0) return;

    const confirmed = await this.confirmAction(
      t('delete_confirm', { size: this.diskService.formatSize((selectedProjects as any[]).reduce((acc, curr) => acc + curr.size, 0)) })
    );

    if (!confirmed) return;

    s.start(t('cleaning'));
    const dryRun = this.isDryRun();
    const finalResults = await this.diskService.cleanPaths(
      (selectedProjects as any[]).map(p => p.path),
      { dryRun }
    );
    s.stop(dryRun ? chalk.yellow('[DRY RUN] ' + t('clean_complete')) : t('clean_complete'));

    this.renderSummary(selectedProjects as any[], finalResults, dryRun);
  }

  // Temizlik kategorilerini seçenekler olarak döndürür (eklenti + özel yollar dahil)
  private getCategoryOptions(): Array<{ value: string; label: string }> {
    const options = Object.keys(getCleanPaths()).map(key => ({
      value: key,
      label: t(`cat_${key.toLowerCase()}` as any),
    }));

    for (const cleaner of this.activePlugin?.cleaners ?? []) {
      options.push({ value: `PLUGIN_${cleaner.name}`, label: `[CUSTOM] ${cleaner.name}` });
    }

    if (this.configService.get('customCleanPaths').length > 0) {
      options.push({ value: 'CUSTOM_PATHS', label: t('custom_clean_paths') });
    }

    return options;
  }

  // Seçilen kategorilerde tarama yapar
  private async performScan(categories: string[]) {
    const s = spinner();
    s.start(t('scanning'));

    const allPaths = getCleanPaths() as unknown as Record<
      string,
      Array<{ name: string; path: string; description: string }>
    >;
    const selectedPaths: Array<{ name: string; path: string; description: string }> = [];

    for (const category of categories) {
      if (category.startsWith('PLUGIN_')) {
        const cleaner = this.activePlugin?.cleaners?.find(c => `PLUGIN_${c.name}` === category);
        if (cleaner) {
          for (const target of cleaner.paths) {
            selectedPaths.push({
              name: cleaner.name,
              path: path.resolve(target),
              description: cleaner.name,
            });
          }
        }
        continue;
      }

      if (category === 'CUSTOM_PATHS') {
        for (const target of this.configService.get('customCleanPaths')) {
          selectedPaths.push({
            name: t('custom_clean_paths'),
            path: path.resolve(target),
            description: '',
          });
        }
        continue;
      }

      const items = allPaths[category];
      if (items) selectedPaths.push(...items);
    }

    const results = await Promise.all(
      selectedPaths.map(async item => ({
        ...item,
        size: await this.diskService.calculateSize(item.path),
      }))
    );

    s.stop(t('scan_complete'));
    return results;
  }

  // Kullanıcıdan onay alıp temizliği gerçekleştirir
  private async confirmAndExecuteCleanup(scanResults: any[]): Promise<void> {
    const itemsWithData = scanResults.filter(item => item.size > 0);
    
    if (itemsWithData.length === 0) {
      UI.warn('\n' + t('no_items') + '\n');
      return;
    }

    // Silinecek yolları detaylıca göster
    UI.header(t('clean_list_title'));
    itemsWithData.forEach(item => {
      UI.subHeader(`${item.name} (${this.diskService.formatSize(item.size)})`);
      UI.dim(`  ➜ ${item.path}`);
    });
    console.log('');

    const totalSize = itemsWithData.reduce((acc, curr) => acc + curr.size, 0);
    const confirmed = await this.confirmAction(
      t('delete_confirm', { size: this.diskService.formatSize(totalSize) })
    );

    if (!confirmed) {
      return;
    }

    const s = spinner();
    s.start(t('cleaning'));
    const dryRun = this.isDryRun();
    const finalResults = await this.diskService.cleanPaths(
      itemsWithData.map(i => i.path),
      { dryRun }
    );
    s.stop(dryRun ? chalk.yellow('[DRY RUN] ' + t('clean_complete')) : t('clean_complete'));

    this.renderSummary(itemsWithData, finalResults, dryRun);
  }

  // Temizlik özetini ekrana basar
  private renderSummary(itemsWithData: any[], finalResults: any, dryRun?: boolean): void {
    const totalCleanedSize = itemsWithData.reduce((acc, curr) => acc + curr.size, 0) - finalResults.skippedSize;
    
    UI.header((dryRun ? '[DRY RUN] ' : '') + t('summary_title'));
    
    UI.tableRow(dryRun ? 'Potential Space' : t('cleaned_area'), this.diskService.formatSize(dryRun ? finalResults.cleanedSize : totalCleanedSize), 'green');
    UI.tableRow(t('skipped_area'), this.diskService.formatSize(finalResults.skippedSize), 'yellow');
    UI.tableRow(t('skipped_count'), finalResults.skippedCount.toString(), 'blue');
    
    UI.divider();
    
    if (finalResults.skippedCount > 0) {
      UI.subHeader(isTR() ? 'Neden Bazı Dosyalar Atlandı?' : 'Why were some files skipped?');
      if (finalResults.skippedReasons && finalResults.skippedReasons.length > 0) {
        // En yaygın 3 nedeni göster (ekranı kirletmemek için)
        const uniqueReasons = [...new Set(finalResults.skippedReasons)].slice(0, 3);
        uniqueReasons.forEach(reason => UI.item(reason as string, 'yellow'));
      } else {
        UI.dim(t('skipped_note'));
      }
      
      UI.info(isTR() 
        ? 'İpucu: Çoğu erişim hatası "sudo" kullanmadığınızda veya terminale "Tam Disk Erişimi" vermediğinizde oluşur.' 
        : 'Tip: Most access errors occur when not using "sudo" or not granting "Full Disk Access" to terminal.');
    }
    console.log('');
  }

  /**
   * Salt-okunur, etkileşimsiz sağlık taraması.
   * `--check --json` ile makine tarafından okunabilir rapor üretir.
   * Hiçbir UI yazdırmaz, hiçbir dosya silmez.
   */
  async runCheck(): Promise<Record<string, unknown>> {
    const locale = this.options.locale ?? getSystemLocale();
    setLocale(locale);

    const packageManager = await this.projectService.getPackageManager();
    const project = await this.projectService.checkOutdated();
    const audit = await this.projectService.checkVulnerabilities();
    const env = await this.envService.validate(process.cwd());
    const leaks = await this.securityService.scanForLeaks(process.cwd());

    return {
      app: 'DevDoctor',
      version: this.pkg.version,
      locale,
      packageManager: {
        ...packageManager,
        fallback: packageManager.declared !== null && packageManager.declared !== packageManager.name,
      },
      project,
      audit,
      env,
      secrets: {
        count: leaks.length,
        findings: leaks.map(leak => ({
          file: leak.file,
          type: leak.type,
          line: leak.line,
        })),
      },
    };
  }
}
