# Kasir DevSecOps YDP 2026

Aplikasi kasir dengan React, NGINX, Express, PostgreSQL dan Docker Compose. Admin mengelola produk, akun kasir dan laporan. Kasir mencatat penjualan dan melihat riwayatnya sendiri. Suricata, Prometheus, Grafana, Alertmanager dan Wazuh mendukung observabilitas dan penanganan insiden.

- [Panduan presentasi dan rehearsal](docs/demo-devsecops.md)
- [PRD dan threat model](docs/PRD.md)
- [Laporan perbaikan dan matriks 17 kriteria rubrik](reports/remediasi-devsecops-20261201.md)
- [Remediasi Wazuh dan image monitoring](reports/remediasi-monitoring-wazuh-20261201.md)
- [Bukti Trivy enam komponen aplikasi dan sensor](reports/trivy/remediasi-image-lokal-20261201.json)
- [Workflow GitHub Actions](.github/workflows/container-security.yml)

## Rehearsal terisolasi

Dari direktori repo pada Linux atau WSL dengan Docker aktif, jalankan:

```bash
bash ops/verify-security-staging.sh
```

Skrip membuat jaringan dan database sementara, memasang sertifikat dan rahasia sementara, serta menguji HTTPS, login, RBAC, CSRF, checkout, idempotensi, riwayat dan restore. ZAP Baseline pasif memeriksa instance yang sama. Hasil tersedia di `staging-evidence/`. Untuk memeriksa fungsi inti sebelum ZAP tersedia, gunakan `--smoke-only`.

## Pemeriksaan GitHub

Pull request dan push branch menjalankan tes, SAST, SCA, secret scanning, Checkov, scan image aplikasi dan staging. Tag rilis `v*` dan dispatch manual menambahkan gate High/Critical untuk image vendor. Job `Required security checks` merangkum hasil yang berlaku untuk event tersebut. Atur job tersebut sebagai required check di GitHub sebelum merge atau promosi rilis.

Demo memakai `docker-compose.yml` bersama `docker-compose.hardened.yml`. Database dan setup runtime memakai image hardened yang sama, sehingga CI memindainya sekali. Konfigurasi lokal yang memakai Wazuh membutuhkan stack dan volume Wazuh yang terpisah. Untuk stack lokal yang sudah dipasang, gunakan panduan presentasi. Rahasia, sertifikat privat, backup database, dan artefak staging lokal dikeluarkan dari paket Git.
