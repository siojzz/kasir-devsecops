# Demo proyek Kasir DevSecOps

**Durasi 8 menit.** Siapkan browser, Docker Desktop atau WSL, akun Admin dan Kasir demo yang sudah dibuat, dan data sintetis. Gunakan tab Grafana/Wazuh dari instalasi lokal. Hindari menampilkan terminal dengan file environment atau kunci TLS terbuka.

## Persiapan sebelum presentasi

Dari root repo di WSL, cek layanan yang sudah dipasang.

```bash
docker compose -f docker-compose.yml -f docker-compose.hardened.yml ps
docker compose -f monitoring/compose.yaml ps
curl -fkSs https://127.0.0.1:18443/api/health
```

Respons API yang diharapkan adalah `{"status":"ok"}`. Buka aplikasi di `https://localhost:18443`, Grafana di `http://localhost:3001`, Prometheus di `http://localhost:9090`, dan Alertmanager di `http://localhost:9093`. Kepercayaan sertifikat browser mengikuti CA staging yang dipasang pada mesin demo. Gunakan URL Wazuh sesuai konfigurasi lokal.

Jika perlu membuat Admin demo pada database yang memang disiapkan untuk presentasi, gunakan perintah interaktif berikut. Masukkan password di terminal saat diminta.

```bash
docker compose -f docker-compose.yml -f docker-compose.hardened.yml exec backend /nodejs/bin/node scripts/create-admin.js
```

Jalankan rehearsal terisolasi sebelum presentasi dan siapkan [laporan remediasi](../reports/remediasi-devsecops-20261201.md) sebagai bukti cadangan.

## Rollback antar-image dari checkout baru

Gunakan Bash di Linux atau WSL dengan Docker aktif, Ansible, Git, dan OpenSSL. Jalankan dari root repo pada branch `fix/ci-workflow-categories`. Gunakan clone dengan riwayat lengkap agar commit kandidat `5e68e62` tersedia.

```bash
docker build -f backend/Dockerfile -t kasir-backend:release-scan-candidate .

rollback_src="$(mktemp -d)"
git archive 5e68e6214076355f90231563edf0201a1cdfa232 | tar -x -C "$rollback_src"
cp .dockerignore "$rollback_src/.dockerignore"
cp backend/Dockerfile "$rollback_src/backend/Dockerfile"
docker build -f "$rollback_src/backend/Dockerfile" \
  -t kasir-backend:rollback-candidate-5e68e62 "$rollback_src"
```

Kandidat menggunakan kode backend lama dan Dockerfile dari branch demo karena commit kandidat belum memiliki Dockerfile backend. Siapkan database uji sekali pada instalasi baru. Perintah berikut membuat jaringan internal dan database staging tanpa port host.

```bash
docker network create --internal kasir-rollback-test-net
docker volume create kasir-rollback-test-data
export POSTGRES_PASSWORD="$(openssl rand -hex 24)"
docker run -d --name kasir-rollback-test-db \
  --network kasir-rollback-test-net \
  -e POSTGRES_USER=rollback_test -e POSTGRES_DB=kasir_rollback_test \
  -e POSTGRES_PASSWORD \
  -v kasir-rollback-test-data:/var/lib/postgresql \
  --health-cmd 'pg_isready -h 127.0.0.1 -U rollback_test -d kasir_rollback_test' \
  --health-interval 2s --health-retries 20 postgres:18
```

Ulangi perintah inspeksi sampai hasilnya `healthy`. Migrasi dilakukan pada database staging. Jalankan blok ini dari shell yang sama agar kata sandi yang baru dibuat masih tersedia.

```bash
docker inspect -f '{{.State.Health.Status}}' kasir-rollback-test-db
export DATABASE_URL="postgresql://rollback_test:${POSTGRES_PASSWORD}@kasir-rollback-test-db:5432/kasir_rollback_test"
docker run --rm --network kasir-rollback-test-net -e DATABASE_URL \
  kasir-backend:release-scan-candidate scripts/migrate.js
unset DATABASE_URL POSTGRES_PASSWORD
```

Untuk mengulang demonstrasi, jalankan database uji yang sudah dibuat dengan `docker start kasir-rollback-test-db`, tunggu status `healthy`, lalu jalankan:

```bash
ansible-playbook -i ops/ansible/inventory/inventory.ini \
  -e "ansible_python_interpreter=$(command -v python3)" \
  ops/ansible/playbooks/demo-staging-rollback.yml
```

Tunjukkan baris `BEFORE` dan `AFTER`. Image ID harus berbeda dan kedua fase harus melaporkan `container_health=healthy` serta `GET /api/health={"status":"ok"}`. Playbook membersihkan container backend sementara setelah demonstrasi. Database uji dapat dihentikan dengan `docker stop kasir-rollback-test-db`.

## Bukti per kategori di GitHub Actions

Buka **Kasir DevSecOps - Required Checks** untuk melihat semua pemeriksaan pada commit yang sama. Untuk menunjukkan satu kontrol, pilih kategori di sidebar dan gunakan run pada branch yang sedang dipresentasikan.

| Kategori | Bukti yang ditampilkan |
|---|---|
| [CI - Kasir DevSecOps](../.github/workflows/ci.yml) | Tes backend, lint frontend, dan hasil build. |
| [SCA - Dependency Scan](../.github/workflows/dependency-scan.yml) | Audit lockfile npm backend dan frontend. OWASP Dependency-Check tersedia sebagai opsi manual tambahan. |
| [Semgrep - Security Scan](../.github/workflows/semgrep.yml) | Hasil Semgrep dan artifact `semgrep-results`. |
| [Gitleaks - Secret Scan](../.github/workflows/secret-scan.yml) | Pemeriksaan kredensial pada riwayat Git. |
| [Container Images - Trivy](../.github/workflows/trivy.yml) | Lima image Kasir pada PR. Tiga belas image Kasir, monitoring, dan Wazuh pada push. Lihat artifact `trivy-*` untuk hasil per image. |
| [Infrastructure - Checkov](../.github/workflows/checkov.yml) | Pemeriksaan Dockerfile dan playbook Ansible. |
| [OWASP ZAP - Baseline Scan](../.github/workflows/zap.yml) | ZAP Baseline dan uji runtime, termasuk rollback konfigurasi dan restore pada staging. |

Push kode biasa memakai pipeline gabungan. Workflow kategori juga membuat run tersendiri ketika file workflow kategorinya diubah agar buktinya dapat dibuka langsung dari sidebar. Untuk demo gunakan run yang sudah selesai.

## Urutan presentasi

| Waktu | Tampilkan | Yang disampaikan |
|---|---|---|
| 0:00–1:00 | [Arsitektur dan STRIDE](PRD.md) | Alur browser → NGINX → API → PostgreSQL, jaringan DB internal, ancaman perubahan stok dan akses riwayat lintas kasir. |
| 1:00–3:00 | Aplikasi | Login sebagai Admin dan tampilkan katalog atau akun Kasir. Login sebagai Kasir di sesi browser terpisah, pilih produk uji, bayar, lalu tampilkan struk dan riwayat. |
| 3:00–4:30 | [Security gate](../.github/workflows/security-gate.yml) dan output rehearsal | Tunjukkan hasil tes, RBAC/CSRF, checkout dan pengulangan request yang menghasilkan satu penjualan. Jelaskan gate PR serta scan monitoring dan Wazuh saat push. Gunakan run GitHub jika sudah tersedia. |
| 4:30–5:30 | [Bukti Trivy](../reports/trivy/release-all-severities-20261202.json) | Tunjukkan jumlah mentah untuk 13 image, digest yang dipindai, dan tanggal database Trivy. Jelaskan bahwa satu temuan pada severity apa pun menggagalkan gate rilis. |
| 5:30–7:00 | Grafana, Prometheus, Alertmanager, Wazuh | Tunjukkan probe aktif. Jelaskan pengukuran staging dari pending sampai penerimaan webhook serta bukti indeks untuk IDS dan audit PostgreSQL. |
| 7:00–8:00 | [Matriks rubrik](../reports/remediasi-devsecops-20261201.md) | Tunjukkan rollback konfigurasi, checkout setelah pulih, dan restore staging. Jelaskan status CI GitHub dan pengumpulan LMS. |

## Jawaban singkat saat ditanya

- **Apa arti Trivy 0?** Database Trivy yang tercatat tidak mengembalikan temuan untuk paket dan dependensi yang dikenali pada 13 digest di laporan. Hasil tes aplikasi, TLS, rollback, dan pemulihan event berasal dari uji staging.
- **Apa yang mencegah transaksi ganda?** Backend menerima kunci idempotensi per kasir. Pada rehearsal, permintaan yang diulang mengembalikan struk yang sama dan stok hanya berkurang sekali.
- **Kenapa Suricata punya pengecualian Checkov?** Entrypoint perlu inisialisasi packet capture. Proses sensor kemudian memakai akun `suricata`. Health check memverifikasi UID proses utama dan hasil scan mencatat pengecualian itu.
- **Bagaimana cara membuktikan recovery?** Backend staging sengaja dijalankan dengan konfigurasi yang salah. Setelah konfigurasi dikembalikan, checkout lulus dalam 8–9 detik. Uji restore database juga memverifikasi satu record audit pada hasil pemulihan.
