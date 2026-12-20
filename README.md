# 👨‍⚕️ DevDoctor — Geliştirici Makinesi Bakım Aracı

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://opensource.org/licenses/MIT)
[![Node.js](https://img.shields.io/badge/node-%3E%3D20-brightgreen.svg)](https://nodejs.org/)
[![Version](https://img.shields.io/badge/version-0.3.0-orange.svg)](package.json)

**DevDoctor**, geliştiricinin kendi makinesini *geliştirici gözüyle* denetleyen ve bakımını yapan etkileşimli bir CLI'dır.

Genel temizlik araçlarından farkı şudur: `node_modules` ile kaynak kodu ayırt eder, lockfile'ı tanır, `.env`'nin ne olduğunu bilir, bir portun arkasındaki sürecin ne olduğunu sorgular. Yani **kodun bağlamını bilerek** çalışır.

---

## 🎯 Kimler için?

- Node / React Native / Android geliştiricileri,
- Yeni makine kurulumu yapan, ortamı her seferinde sıfırdan kuranlar,
- Ekibiyle aynı geliştirme ortamı kontrollerini paylaşmak isteyenler,
- Diski cache, Docker imajı ve eski `node_modules` ile dolanlar.

---

## 🚀 Kurulum (GitHub)

Dağıtım **npm registry üzerinden değil, doğrudan GitHub deposundan** yapılır. npm kurulu olmak zorunda değildir; Node 20+ ile gelen `corepack` pnpm'i sağlar.

### macOS / Linux — tek komut

```bash
curl -fsSL https://raw.githubusercontent.com/ysf-bkr/devDoctor/main/install.sh | bash
```

Script depoyu `~/.DevDoctor` klasörüne clone eder, `pnpm install --frozen-lockfile` + `pnpm build` çalıştırır ve `~/.local/bin/DevDoctor` shim'ini oluşturur. Gerekirse PATH'e ekleyin:

```bash
export PATH="$HOME/.local/bin:$PATH"
DevDoctor --version
```

### Windows (PowerShell)

```powershell
irm https://raw.githubusercontent.com/ysf-bkr/devDoctor/main/install.ps1 | iex
```

### Manuel / pnpm ile git'ten global kurulum

```bash
git clone https://github.com/ysf-bkr/devDoctor.git ~/.DevDoctor
cd ~/.DevDoctor
corepack enable
corepack prepare pnpm@9.15.9 --activate
pnpm install --frozen-lockfile
pnpm build
pnpm link --global        # pnpm global bin dizini PATH'te olmalı
DevDoctor --version
```

Alternatif: `pnpm add -g github:ysf-bkr/devDoctor` — depoda `prepare` scripti olduğu için derleme kurulum sırasında çalışır.

### Repo üzerinde geliştirme

```bash
pnpm install
pnpm dev          # tsx src/index.ts
pnpm build        # tsc -> dist/
pnpm test         # vitest run
```

---

## 🧩 Ne yapar?

### 1. CLEAN — Güvenli temizlik
Kategoriler: Sistem, Geliştirici araçları, IDE, Paket yöneticileri, Tarayıcılar, Docker, Projeler, Onarım.

- Boyutları tarar, **ne silineceğini gösterir**, onay alır.
- `--dry-run` ile hiçbir şey silmeden önizleme yapar.
- `.env`, `.git`, `.ssh`, `.gnupg`, `src/` ve uygulamanın kendi dizini **korunur**.
- **Deep Scan:** dizinlerde eski `node_modules` klasörlerini bulur (en eski önce sıralar), seçtirir, temizler.

### 2. SETUP — Geliştirici ortamı kurulumu
Sistemdeki geliştirici araçlarını platforma uygun terminal komutlarıyla (macOS → `brew`, Windows → `winget`, Linux → `apt`/`snap`/`corepack`) tespit eder; kurar, kaldırır, onarır.

| Kategori | Araçlar |
|---|---|
| Temel | Git, Node.js, pnpm, Yarn, Bun, TypeScript, Homebrew (macOS), GitHub CLI, jq |
| Mobil | Xcode Command Line Tools (macOS), CocoaPods (macOS), Watchman (macOS), Android Studio, React Native CLI, Expo CLI, ADB, Android Emulator (AVD) |
| Web / Backend | Python, Go, Rust (rustup), JDK 17, PostgreSQL, Redis, MongoDB, Nginx, Docker, VS Code |

- Kur / kaldır / onar / **Quick Fix** ile toplu otomatik onarım.
- Global CLI paketleri (`TypeScript`, `React Native CLI`, `Expo CLI`) **tespit edilen paket yöneticisiyle** kurulur (`pnpm add -g`, `yarn global add`, `bun add -g`, gerekirse `npm install -g`).
- Bir araç platformda desteklenmiyorsa otomatik komut yerine yönlendirici bilgi gösterilir.
- `ANDROID_HOME` otomatik tespiti ve `.zshrc`/`.bashrc`'a yazılması.
- Android sanal cihazı (AVD) oluşturma.

### 3. DOCTORS — 11 uzman doktor

| Doktor | İş |
|---|---|
| PROJECT | Bağımlılık güncelliği + güvenlik açığı (lockfile'a göre pnpm/yarn/bun/npm) |
| ENV | `.env` dosyasını `.env.example` ile karşılaştırır, eksikleri ekler |
| DOCKER | Daemon durumu, `prune`, en büyük 5 imaj |
| GIT | Repo durumu, takip edilmeyen dosyaların temizliği |
| PORT | Dinleyen portlar ve süreçleri, PID doğrulamalı sonlandırma |
| CONFIG | Dotfile'ları listeler / yedekler |
| SERVICE | PostgreSQL, Redis, MongoDB, Docker, Nginx durumları |
| BROWSER | Tarayıcı önbelleklerini temizler |
| PERFORMANCE | Gerçek shell komutlarının zamanını ölçer |
| SECURITY | `.env` dahil gizli anahtar/token taraması |
| GHOST | Kaynak tüketen arkaplan süreçleri |

### 4. UPDATE — Araç güncelleme
Homebrew, pnpm, npm, rustup, Bun ve macOS yazılım güncellemeleri (pnpm-first sıralı).

### 5. EKLENTİ — Ekibe özel kontroller
Proje köküne `DevDoctor.config.js` koyarsın:

```js
export default {
  name: 'Ekibim',
  doctors: [
    {
      name: 'Zorunlu servis',
      check: async () => ({ status: 'OK', details: 'Çalışıyor' }),
    },
  ],
  cleaners: [
    { name: 'Ekip cache', paths: ['./.cache', './tmp'] },
  ],
};
```

`cleaners` ve eve ait `customCleanPaths` doğrudan CLEAN menüsüne eklenir.

---

## ⚙️ Yapılandırma

Kullanıcı ayarları: `~/.DevDoctorrc.json`

```json
{
  "locale": "tr",
  "dryRun": false,
  "customCleanPaths": ["/Users/me/Downloads/.cache"]
}
```

Log: `~/.DevDoctor.log` (çalıştırılan projeyi kirletmez). `DEV_DOCTOR_LOG` ile değiştirilebilir.

---

## 🛠️ Komut satırı seçenekleri

```bash
DevDoctor                      # etkileşimli menü
DevDoctor --dry-run            # temizlikte sadece önizle
DevDoctor --yes                # onayları otomatik ver (dikkatli kullan)
DevDoctor --locale en          # arayüz dilini zorla
DevDoctor --check --json       # salt-okunur sağlık raporu (JSON)
DevDoctor --help               # yardım
DevDoctor --version            # sürüm
```

Ortam değişkenleri: `DRY_RUN=1`, `DEV_DOCTOR_LOCALE=tr|en`, `LOG_LEVEL=debug`.

---

## 🛡️ Güvenlik ilkeleri

1. Paket yöneticisi **lockfile'dan** belirlenir; npm kurulu değilse pnpm/yarn/bun kullanılır.
2. Silmeden önce boyut ve hedef gösterilir; onay alınır.
3. Kaynak kod, gizli anahtar dosyaları ve vcs geçmişi dokunulmaz.
4. PID ve kullanıcı adı gibi kabuğa giren değerler doğrulanır.
5. Tüm işlemler eve ait log dosyasına kaydedilir.

---

## 🌍 Platform desteği

| Platform | Durum |
|---|---|
| macOS | Tam destek (birincil) |
| Linux | Makul destek |
| Windows | Deneysel (`wmic` ve glob farkları nedeniyle sınırlı) |

---

## 📁 Mimari

Mimari: `src/core` (tipler, shared utils, PackageManagerService) → `src/modules` (clean, setup, doctors, update) → `src/controllers` (UI akışı). Veri işlemleri servislerin içindeki private helper metodlarıyla yürür; tipler `src/core/types.ts` içinde markalanmıştır.

> Bu README, projenin kapsamını tanımlar.