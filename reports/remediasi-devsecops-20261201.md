# Laporan remediasi DevSecOps Kasir YDP 2026

**Tanggal 1 Desember 2026 · Lingkungan Docker Desktop lokal**

## Perubahan dan status rilis

Frontend dan ketiga komponen Wazuh dipulihkan dengan recreate dari konfigurasi Compose yang sama. HTTPS melalui NGINX mengembalikan status sehat dan probe Prometheus untuk frontend, backend, serta PostgreSQL kembali lulus. Filebeat berhasil terhubung ke indexer melalui TLS. Query Wazuh mengembalikan 44 event monitoring terindeks pada saat verifikasi. Compose frontend sekarang menolak path file sertifikat yang hilang sebelum Docker membuat direktori pengganti.

Workflow keamanan berlaku pada PR, push, dan dispatch manual. Pemeriksaan meliputi tes backend, lint dan build frontend, audit npm kedua lockfile, Semgrep, Gitleaks pada riwayat Git, Checkov, gate image, dan staging terisolasi. Trivy menghasilkan artefak berdasarkan ID image. Backend harus lolos tanpa temuan pada seluruh severity. Image lain gagal pada High atau Critical yang berlaku. Tag rilis `v*` dan dispatch manual juga mewajibkan gate image monitoring dan Wazuh. Gate Manager menyimpan scan mentah dan memvalidasi bukti OpenVEX per digest untuk advisory Packetbeat. Job gabungan **Required security checks** gagal jika salah satu pemeriksaan yang berlaku gagal.

**Demo lokal siap direhearsal. Rilis penuh masih tertahan.** Cross-check terbaru pada 13 container aktif menemukan 0 Critical dan 0 High yang berlaku. Scan mentah Manager masih mencatat satu advisory Packetbeat yang dinilai tidak berlaku untuk digest terpasang. Checkov mencatat satu pengecualian khusus inisialisasi Suricata, dengan verifikasi UID proses sensor pada health check. Hasil workflow di GitHub, perlindungan branch, registry, dan promosi image masih memerlukan bukti. [Bukti rollout dan cross-check terbaru](remediasi-monitoring-wazuh-20261201.md)

## Hasil scan image sebelum rollout Wazuh

| Komponen | Temuan sebelum → sesudah | High sesudah | Critical sesudah |
|---|---:|---:|---:|
| Backend | 0 → 0 | 0 | 0 |
| Frontend | 0 → 0 | 0 | 0 |
| PostgreSQL hardened | 10 → 0 | 0 | 0 |
| Setup runtime PostgreSQL | 506 → 0 | 0 | 0 |
| Suricata | 135 → 0 | 0 | 0 |
| Webhook bridge | 267 → 0 | 0 | 0 |
| Grafana 13.3.2 | 89 → 73 | 15 | 0 |
| Pushgateway 1.11.4 | 43 → 23 | 6 | 0 |
| Alertmanager 0.35.1 | 8 → 6 | 2 | 0 |
| Prometheus | 8 → 8 | 2 | 0 |
| Blackbox Exporter | 4 → 4 | 1 | 0 |
| Wazuh Manager 4.14.9 | 374 → 374 | 210 | 10 |
| Wazuh Indexer 4.14.9 | 80 → 80 | 70 | 0 |
| Wazuh Dashboard 4.14.9 | 80 → 80 | 70 | 0 |

Baseline setup runtime, Wazuh Indexer, dan Wazuh Dashboard menggunakan cakupan paket OS. Baris yang tidak berubah menggunakan hasil audit awal untuk image yang sama. Kandidat Wazuh Manager 4.14.10 menghasilkan 322 temuan termasuk 164 High dan 10 Critical. Kandidat resmi 4.14.11 menghasilkan 283 temuan termasuk 130 High dan 10 Critical. Kedua kandidat dipindai tanpa mengganti instalasi demo. [Bukti scan ulang enam image lokal](trivy/remediasi-image-lokal-20261201.json)

## Hasil verifikasi lokal

- Tes backend **25/25 lulus**. Semgrep melaporkan 0 temuan pada 43 file. Gitleaks melaporkan 0 temuan pada 34 commit lokal. Audit npm frontend dan backend masing-masing 0 temuan. Actionlint lulus.
- Ansible hardening audit di localhost menghasilkan **15 OK, 0 gagal**. Pemeriksaan membuktikan jaringan DB internal, backend dan DB tanpa port host, frontend terikat loopback, dan PostgreSQL berjalan sebagai UID 70 dengan zero effective capabilities. Output Docker inspect yang berpotensi berisi rahasia disembunyikan.
- Uji staging memakai file rahasia yang hanya dipasang pada backend ujian. HTTPS dengan verifikasi sertifikat, login kasir, atribut cookie, penolakan akses admin, CSRF, dan logout lulus. Checkout sintetis menghasilkan struk Rp30.000 dan kembalian Rp20.000. Pengulangan request mengembalikan transaksi yang sama dan stok berkurang sekali dari 5 menjadi 3. Restore mengembalikan satu record audit.
- ZAP Baseline pasif memeriksa 7 URL publik pada staging setelah penambahan HSTS untuk host DNS. Hasil akhir **0 High, 0 Medium, 0 Low** dan 3 jenis catatan informasional. [Ringkasan ZAP](zap-staging-20261201.json)
- Backup PostgreSQL lokal tersimpan di volume Docker `kasir-db-pre-remediation-20261201173512` dan katalog dump lulus pemeriksaan sebelum penggantian image. Database aktif sehat setelah upgrade, setup role selesai dengan kode 0, dan HTTPS kembali melaporkan status sehat.
- Checkov lulus dengan 232 pemeriksaan Dockerfile, 2 pemeriksaan Ansible dan satu pengecualian `CKV_DOCKER_3` khusus Suricata. Entrypoint vendor memulai packet capture, kemudian PID 1 berjalan sebagai akun `suricata`. Health check menguji UID tersebut. Kapabilitas Docker untuk sensor mengikuti konfigurasi awal.

## Matriks penilaian

Pemeriksaan staging 2 Desember 2026 memverifikasi rollback konfigurasi backend dalam **8–9 detik** sampai checkout berhasil. Satu baris audit `ACCESS_DENIED` yang ditulis Kasir ke PostgreSQL diekspor dengan empat kolom minimum dan ditemukan di Wazuh dalam **15,5–17,4 detik** dari pengiriman batch. Uji alert `KasirBackendDown` menggunakan rule dan webhook repositori di jaringan terisolasi, dengan status pending teramati dalam **1,7 detik**, firing dalam **66,3 detik**, dan diterima webhook dalam **76,1 detik** sejak simulasi probe gagal. [Skrip staging](../ops/verify-security-staging.sh) · [Skrip validasi SIEM](../ops/verify-wazuh-candidates.py) · [Skrip uji eskalasi](../ops/verify-alert-escalation.py)

| ID | Bobot | Bukti setelah remediasi | Yang masih diperlukan |
|---|---:|---|---|
| 1.1 | 5% | PRD, arsitektur, health HTTPS lokal | Review rancangan dan demo checkout |
| 1.2 | 10% | Threat model STRIDE dan kontrol autentikasi yang diuji | Review risiko tersisa dan bukti per mitigasi |
| 2.1 | 10% | SAST Semgrep pada PR/push dan verifikasi lokal | Run GitHub pada commit penilaian |
| 2.2 | 8% | npm audit kedua lockfile 0 temuan dan otomatisasi CI | Bukti run CI tersimpan |
| 2.3 | 7% | Gitleaks pada 34 commit tanpa temuan. Backend mendukung rahasia dari file dan tersedia overlay Compose. | Pasok file rahasia dari penyimpanan terkelola pada deployment resmi serta dokumentasikan rotasi. Private key TLS staging lokal tetap di luar Git. |
| 3.1 | 5% | Gate Trivy untuk image aplikasi dan pendukung. Webhook dan Suricata dibangun ulang. | Bukti push registry hanya untuk digest yang lolos gate |
| 3.2 | 5% | Checkov dan audit runtime localhost 15 OK. Pengecualian inisialisasi Suricata didokumentasikan dan UID runtime diverifikasi. | Audit kontrol CIS pada host target dan review pengecualian |
| 3.3 | 10% | Jaringan PostgreSQL internal, backend/DB tanpa port host, sensor Suricata sehat | Bukti firewall efektif, batas kapabilitas IDS, dan penerimaan event IDS |
| 4.1 | 10% | Job gabungan gagal jika job keamanan gagal. Semua image diperiksa atas High/Critical. | Jadikan job gabungan syarat merge dan promosi. Selesaikan temuan yang memblokir. |
| 4.2 | 10% | Uji HTTPS, RBAC, CSRF, checkout dan restore lulus. ZAP Baseline pasif 0 High, Medium, dan Low. | Reproduksi hasil pada workflow GitHub dan lengkapi cakupan endpoint yang memerlukan sesi |
| 4.3 | 5% | Cache npm dan matriks image paralel | Kumpulkan p50/p95 dari run GitHub yang sebanding |
| 5.1 | 10% | IDS sintetis dan satu audit Kasir dari PostgreSQL berhasil masuk ke Indexer staging | Alur audit staging menggunakan ekspor batch. Pengiriman otomatis terus-menerus belum dipasang. |
| 5.2 | 10% | Uji rule `KasirBackendDown` mencatat pending, firing, dan penerimaan webhook | Simpan bukti notifikasi dari kanal eskalasi resmi jika dipakai saat penilaian. |
| 5.3 | 5% | Rollback konfigurasi backend memulihkan checkout dalam 8–9 detik. Restore database juga lulus. | Bukti rollback antarversi image masih terpisah dari latihan konfigurasi ini. |
| 6.1 | 5% | PRD dan laporan ini tersedia | Bukti pengumpulan LMS minggu 6 |
| 6.2 | 5% | Stack lokal sudah kembali berjalan untuk demo | Presentasi dan bukti minggu 11 |
| 6.3 | 5% | Hasil pengukuran siap dirujuk pada paper | Paper dan bukti pengumpulan LMS minggu 14 |

Jumlah bobot dari workbook adalah 125%. Gunakan formula penilai untuk nilai resmi.

## Operasi dan reproduksi

- Jalankan `bash ops/verify-security-staging.sh --smoke-only` untuk tes HTTPS, autentikasi, role, CSRF, logout dan restore pada stack sementara. Jalankan tanpa opsi untuk menyertakan ZAP Baseline pasif. Script membersihkan container dan jaringan uji yang dibuatnya.
- Overlay `docker-compose.secrets.yml` menerima path file `KASIR_DATABASE_URL_SECRET_FILE` dan `KASIR_CSRF_SECRET_FILE` dari penyimpanan di luar repositori. Akses baca file harus diberikan kepada UID backend 65532. Gunakan setelah Compose utama dan overlay hardened. Deploy lokal yang aktif masih menggunakan konfigurasi environment yang ada.
- Saat insiden, simpan timestamp alert dan digest aktif, periksa health serta event SIEM. Jalankan playbook pemulihan atau rollback pada kandidat yang disetujui. Setelahnya, cocokkan digest baru, health HTTPS, transaksi uji, dan konsistensi data. Rekam waktu pemulihan dan persetujuan operator.

## Rujukan

- Rubrik Penilaian DevSecOps YDP 2026, sheet Rubrik Penilaian DevSecOps
- [PRD aplikasi kasir](../docs/PRD.md)
- [Panduan demo](../docs/demo-devsecops.md)
- [Workflow DevSecOps](../.github/workflows/container-security.yml)
- [Skrip verifikasi staging](../ops/verify-security-staging.sh)
- [NIST SSDF](https://csrc.nist.gov/pubs/sp/800/218/final)
- [OWASP ASVS](https://asvs.owasp.org/)
- [OWASP ZAP Baseline](https://www.zaproxy.org/docs/docker/baseline-scan/)
- [CIS Docker Benchmark](https://www.cisecurity.org/benchmark/docker)
- [Release notes Wazuh Docker](https://github.com/wazuh/wazuh-docker/releases)
