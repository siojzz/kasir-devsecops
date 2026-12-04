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
