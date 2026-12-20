export interface CliOptions {
  dryRun: boolean;
  yes: boolean;
  json: boolean;
  check: boolean;
  help: boolean;
  version: boolean;
  locale?: 'tr' | 'en';
}

const VALUE_FLAGS = new Set(['--locale']);

const BOOLEAN_FLAGS: Record<string, keyof CliOptions> = {
  '--dry-run': 'dryRun',
  '-y': 'yes',
  '--yes': 'yes',
  '--json': 'json',
  '--check': 'check',
  '--help': 'help',
  '-h': 'help',
  '--version': 'version',
  '-v': 'version',
};

/** Argümanları ayrıştırır. Bilinmeyen flag'ler sessizce yok sayılır. */
export function parseCliArgs(argv: string[] = process.argv.slice(2)): CliOptions {
  const options: CliOptions = {
    dryRun: false,
    yes: false,
    json: false,
    check: false,
    help: false,
    version: false,
  };

  for (let index = 0; index < argv.length; index++) {
    const arg = argv[index];
    if (!arg) continue;

    if (VALUE_FLAGS.has(arg)) {
      const value = argv[index + 1];
      if (value === 'tr' || value === 'en') {
        options.locale = value;
        index++;
      }
      continue;
    }

    const key = BOOLEAN_FLAGS[arg];
    if (key) {
      (options[key] as boolean) = true;
    }
  }

  if (process.env.DRY_RUN === '1') options.dryRun = true;
  if (options.locale === undefined) {
    const envLocale = (process.env.DEV_DOCTOR_LOCALE || '').toLowerCase();
    if (envLocale === 'tr' || envLocale === 'en') options.locale = envLocale;
  }

  return options;
}

export const CLI_HELP = `DevDoctor — geliştirici makinesi bakım ve denetim aracı

Kullanım:
  DevDoctor [seçenekler]

Seçenekler:
  --dry-run       Temizlikte dosya silmez, sadece ne silineceğini gösterir
  -y, --yes       Onay sorularını otomatik onaylar (dikkatli kullanın)
  --locale tr|en  Arayüz dilini zorlar (varsayılan: sistem dili / kayıtlı dil)
  --check         Salt-okunur sağlık taraması yapar
  --json          --check ile birlikte makine tarafından okunabilir JSON verir
  -h, --help      Bu yardımı gösterir
  -v, --version   Sürümü gösterir

Örnekler:
  DevDoctor
  DevDoctor --dry-run
  DevDoctor --locale en --yes
  DevDoctor --check --json
`;
