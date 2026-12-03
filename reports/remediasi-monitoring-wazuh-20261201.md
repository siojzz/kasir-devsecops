# Remediasi image monitoring dan Wazuh

Lingkungan Docker Desktop lokal, 1–2 Desember 2026.

## Perbaikan setelah rerun GitHub Actions

Percobaan kedua di GitHub Actions berhasil membangun Dashboard 4.14.11. Gate kemudian gagal karena Trivy mencatat lima temuan pada image hasil build. [Job Dashboard pada rerun](https://github.com/siojzz/kasir-devsecops/actions/runs/46788325779/job/143253937050)

| Paket | Lokasi | Severity | Versi perbaikan |
|---|---|---|---|
| `ws` | Dependensi plugin `reportsDashboards` dan `wazuh` | 2 High | `7.5.14` |
| `minimatch` | Dependensi runtime Dashboard | 2 Medium | `11.0.8` |
| `node-forge` | Dependensi runtime Dashboard | 1 Low | `1.4.4` |

Image Dashboard yang sudah diperbarui lulus smoke test pemuatan ketiga paket, autentikasi Dashboard melalui HTTPS, serta pengindeksan event Suricata dan audit PostgreSQL di staging. Pemindaian ulang Dashboard dengan database Trivy tanggal 2 Desember 2026 pukul 08.05 WIB menghasilkan 0 temuan mentah.

Pemindaian lokal pada database yang sama menghasilkan **0 Critical, 0 High, 0 Medium, 0 Low, dan 0 Unknown** pada 13 image berdasarkan digest. Rebuild Frontend, PostgreSQL, dan Webhook mengambil `libcrypto3` dan `libssl3` versi `3.5.10-r0` melalui pembaruan Alpine yang sudah ada. Untuk verifikasi lokal Suricata, baseline image hardened diperbarui dengan RPM resmi AlmaLinux bertanda tangan yang juga dipilih oleh DNF pada build rilis. Paket `python3` dan `python3-libs` menjadi `3.9.25-17.el9_9` dan `sqlite-libs` menjadi `3.34.1-12.el9_9`. GitHub Actions membangun kembali Suricata melalui Dockerfile rilis. [Hasil scan lokal 13 image](trivy/release-rerun-20261202.json)

## Verifikasi lanjutan 2 Desember 2026

Trivy 0.77.0, dengan database diperbarui pada 2 Desember 2026 pukul 02.01 WIB, mencatat **nol temuan mentah pada seluruh 13 image**. Jumlah Critical, High, Medium, Low, dan Unknown masing-masing 0. [Scan semua image berdasarkan digest](trivy/release-all-severities-20261202.json)

- **Backend · 0 temuan mentah.** Paket BusyBox, BusyBox binsh, dan SSL client diperbarui ke r32. Migrasi PostgreSQL dan endpoint kesehatan lulus di staging. Smoke test repo juga lulus untuk HTTPS, login, cookie sesi, RBAC, CSRF, logout, rollback konfigurasi, dan backup serta restore database.
- **Wazuh Manager · 0 temuan mentah.** Image rilis mengganti Filebeat dengan Fluent Bit 5.2.1 yang dibangun dari commit resmi dan Zstandard 1.6.0. Shipper meneruskan alert dan arsip dengan autentikasi TLS, template indeks Wazuh, dan antrean persisten. Staging mengindeks event Suricata, mengirim ulang alert serta arsip setelah Indexer restart, dan mengindeks audit PostgreSQL dalam 6,1 detik.
- **Wazuh Dashboard 4.14.11 · 0 temuan mentah.** Image memperbarui Joi, cross-spawn, dan minimatch serta mengganti SDK AWS lama. Uji build memverifikasi penandatanganan SigV4 melalui loopback dan dekripsi ciphertext dari SDK sebelumnya. Dashboard lulus autentikasi TLS bersama Manager dan Indexer 4.14.9 di staging.
- **Grafana 13.1.11 · 0 temuan mentah.** Build memakai seri 13.1 yang masih mendapat patch vendor dan menyediakan datasource Prometheus bawaan. Server memakai Go 1.27.4, `golang.org/x/crypto` 0.59.0, dan OpenFGA 1.23.0. Build mengeluarkan Tempo, Elasticsearch, dan Zipkin yang di luar konfigurasi Kasir. Pada volume staging yang dibuat oleh Grafana 13.3.2, image akhir mempertahankan dashboard yang diprovisi dan berhasil menjalankan query Prometheus. [Siklus dukungan Grafana](https://grafana.com/docs/grafana/latest/upgrade-guide/when-to-upgrade/) · [Datasource Prometheus Grafana](https://grafana.com/docs/grafana/latest/datasources/prometheus/)

Workflow membangun versi Dashboard, Manager dengan Fluent Bit, dan Grafana dari resep rilis. Gate memblokir temuan mentah pada severity apa pun. Staging memakai proyek dan volume sementara. [Workflow](../.github/workflows/container-security.yml)

## Pemeriksaan awal 2 Desember 2026

Pembaruan UUID 11.1.1 dan json-2-csv 5.5.11 menutup tujuh temuan Dashboard. Build menguji UUID versi 4 dari pemanggil lama dan baru serta ekspor CSV dengan kolom bersarang. Digest akhir lulus autentikasi TLS Dashboard dan Indexer serta uji pengindeksan event Suricata. Event audit PostgreSQL Kasir terindeks dalam 8,2 detik. [Scan digest Dashboard yang diuji di staging](trivy/dashboard-compat-20261202.json)

| Kandidat dengan temuan | Critical | High | Medium | Low | Unknown | Total |
|---|---:|---:|---:|---:|---:|---:|
| Wazuh Manager | 0 | 1 | 5 | 0 | 0 | 6 |
| Wazuh Dashboard | 0 | 0 | 2 | 1 | 0 | 3 |
| Grafana | 0 | 0 | 1 | 0 | 1 | 2 |
| **Total** | **0** | **1** | **8** | **1** | **1** | **11** |

Sepuluh image lainnya memiliki hasil 0 pada pemindaian sebelumnya. Ringkasan memakai hasil scan berdasarkan digest tiap kandidat dan hasil scan sebelumnya untuk lima image Kasir. [Scan kandidat monitoring](trivy/candidates-all-severities-20261201.json) · [Scan image Kasir](trivy/active-all-severities-20261201.json)

- **Wazuh Manager.** Keenam temuan ada di binary Filebeat `/usr/share/filebeat/bin/filebeat`. CVE-2025-68388 tercatat pada scan mentah Beats dan telah dinilai sebagai `not_affected` lewat bukti graf kompilasi khusus digest karena paket Packetbeat absen. Wazuh mendokumentasikan kompatibilitas dengan Filebeat-OSS 7.10.2. Penggantian Filebeat perlu uji ulang pengiriman event, pemulihan antrean, dan TLS ke Indexer. [Advisory Packetbeat](https://github.com/advisories/GHSA-fj69-23m4-ccvv) · [Kompatibilitas Wazuh](https://documentation.wazuh.com/current/upgrade-guide/index.html)
- **Wazuh Dashboard.** `node_modules/joi/package.json` masih berisi dua Medium. Kandidat Joi 17.13.9 menurunkan hasil scan Dashboard menjadi satu Low, lalu gagal startup karena ekstensi `@osd/config-schema` masih memakai API Joi 14. Perubahan Joi ditarik. Low berasal dari `node_modules/aws-sdk/package.json`. SDK v2 sudah berakhir dukungannya dan penggantian perlu mempertahankan autentikasi AWS SigV4 pada konektor OpenSearch lama. [Advisory AWS](https://github.com/aws/aws-sdk-js/security/advisories/GHSA-j965-2qgj-vjmq)
- **Grafana.** Binary server masih memuat `golang.org/x/crypto` 0.58.0 (GO-2026-5932). Plugin datasource Prometheus bawaan memakai Go 1.27.3 (CVE-2026-97054). Unduhan resmi plugin 13.3.0 lulus verifikasi SHA-256, tetapi binary paket AMD64 masih memuat Go 1.27.3. Perbaikan memerlukan rilis vendor dengan toolchain yang ditambal atau build dan distribusi plugin yang tetap mematuhi verifikasi tanda tangan. [Rilis Grafana](https://grafana.com/grafana/download/13.3.2?edition=oss&platform=linux) · [Katalog plugin Prometheus](https://grafana.com/api/plugins/prometheus/versions/13.3.0)

Gate rilis GitHub Actions kini mensyaratkan nol temuan mentah di semua severity. Laporan OpenVEX Manager tetap disimpan sebagai bukti penilaian. Raw scan yang berisi temuan tetap menggagalkan rilis. Hasil lokal belum memenuhi syarat push. [Workflow](../.github/workflows/container-security.yml)

## Riwayat audit semua severity

Pemeriksaan 2 Desember 2026 memperbarui UUID ke 11.1.1 di `reportsDashboards`, `wazuhCheckUpdates`, dan `wazuhCore`. Build menguji pembuatan UUID dari tiap plugin. Scan digest Dashboard terbaru mencatat **10 temuan** (9 Medium dan 1 Low), turun dari 13 pada kandidat sebelumnya. Dengan baseline kandidat lain, total terbaru menjadi **18 temuan mentah** dan **17 setelah penilaian OpenVEX Manager**. Syarat semua severity nol untuk push masih terbuka. [Bukti scan Dashboard 2 Desember](trivy/dashboard-uuid-20261202.json)

Trivy 0.77.0 memindai 13 image aktif dan menemukan **154 temuan mentah**. Lima image aplikasi dan pendukung Kasir melaporkan 0 temuan. Seluruh temuan awal berasal dari delapan image Wazuh dan monitoring yang kemudian dibangun ulang sebagai kandidat terpisah. [Bukti semua severity pada image aktif](trivy/active-all-severities-20261201.json)

| Komponen | Temuan mentah aktif | Temuan mentah kandidat |
|---|---:|---:|
| Wazuh Manager | 19 | 6 |
| Wazuh Dashboard | 92 | 13 |
| Wazuh Indexer | 8 | 0 |
| Grafana | 21 | 2 |
| Prometheus | 4 | 0 |
| Alertmanager | 6 | 0 |
| Pushgateway | 2 | 0 |
| Blackbox Exporter | 2 | 0 |
| **Total** | **154** | **21** |

Kandidat masih memiliki 18 Medium, 1 Low, 1 Unknown, dan 1 High mentah. Uji OpenVEX pada digest Manager kandidat kembali menilai High Packetbeat sebagai `not_affected`, sehingga total penilaian kandidat adalah 20. Image demo dipulihkan dengan digest dan volume yang sama setelah Docker Desktop berhenti dan bind mount WSL terputus. Patch tahap ini tetap di image kandidat. [Temuan setiap kandidat berdasarkan digest](trivy/candidates-all-severities-20261201.json)

- **Manager.** Go 1.27.4 dan paket Go/Python patched menutup 13 temuan mentah. Lima Medium masih terlapor pada Filebeat/Beats dan `github.com/docker/distribution`. Trivy belum mencatat versi perbaikan untuk jalur modul Distribution v2. Graf kompilasi kandidat tidak memuat `github.com/docker/distribution/registry/client`, paket yang disebut Go Vulnerability Database. Perubahan ini baru dicatat sebagai bukti investigasi pada Medium. [Advisory Go Database](https://pkg.go.dev/vuln/GO-2026-6778) · [Filebeat yang didukung Wazuh](https://documentation.wazuh.com/current/upgrade-guide/index.html)
- **Dashboard.** Pembaruan Node.js menutup temuan pada DOMPurify, Hono, Wreck, Minimatch, dan paket lain. Sisa 13 adalah AWS SDK v2, Joi, json-2-csv, dan UUID. Advisory AWS tidak menyediakan patch v2. Migrasi SDK dan pembaruan mayor Joi, json-2-csv, serta UUID memerlukan verifikasi pemanggil vendor dan fitur terkait. [Advisory AWS SDK v2](https://github.com/aws/aws-sdk-js/security/advisories/GHSA-j965-2qgj-vjmq)
- **Indexer dan monitoring.** Patch JAR Log4j, HttpClient, dan org.json menghasilkan 0 pada Indexer. Empat layanan Prometheus menghasilkan 0 setelah rebuild dengan Go 1.27.4 dan x/crypto 0.59.0. Grafana tersisa dua temuan dalam binary server dan plugin Prometheus, setelah patch paket Alpine dan pengeluaran datasource yang tidak dipakai demo. [Rilis Go](https://go.dev/doc/devel/release) · [Rilis Grafana yang dipakai](https://grafana.com/grafana/download/13.3.2?edition=oss&platform=linux)

Tiga kandidat Wazuh lulus uji integrasi TLS dan pengindeksan event IDS sintetis. Blackbox, Pushgateway, Alertmanager, dan Grafana merespons endpoint smoke test. Promtool dan Amtool menerima konfigurasi aktif, termasuk 11 rule Prometheus. Sebanyak 25 tes backend lulus, lint frontend selesai dengan tiga peringatan React, dan Actionlint serta Checkov Dockerfile lulus.

GitHub Actions dipatok ke digest Trivy 0.77.0, mencocokkan ID image, dan memuat jumlah setiap severity pada laporan rilis. Push branch akan memicu scan monitoring dan Wazuh bersama pemeriksaan repo lain. Patch dan bukti tahap ini tersimpan lokal karena prasyarat semua severity 0 belum tercapai. Workflow GitHub pada perubahan ini belum dijalankan. [Workflow GitHub Actions](../.github/workflows/container-security.yml)

## Monitoring Kasir

| Komponen | Lokasi yang terdeteksi | Tindakan |
|---|---|---|
| Blackbox Exporter | `/bin/blackbox_exporter` memuat `golang.org/x/net` v0.61.0 | Dibangun dari commit upstream v0.29.1 dengan Go 1.27.3 dan x/net v0.62.0. |
| Pushgateway | `/bin/pushgateway` memuat stdlib Go 1.27.1 dan `golang.org/x/net` v0.58.0 | Dibangun dari commit upstream v1.11.4 dengan toolchain dan dependensi baru. |
| Alertmanager | `/bin/alertmanager` dan `/bin/amtool` memuat `golang.org/x/net` v0.61.0 | Kedua binary dibangun ulang dari v0.35.1, dengan arsip UI resmi yang diperiksa SHA-256-nya. |
| Prometheus | `/bin/prometheus` dan `/bin/promtool` memuat `golang.org/x/net` v0.61.0 | Kedua binary dibangun ulang dari commit upstream v3.16.0 dengan x/net v0.62.0, arsip UI resmi, dan tag modul Go v0.316.0 yang menunjuk commit yang sama. |
| Grafana | `/usr/share/grafana/data/plugins-bundled/` | Sumber 15 High adalah plugin PostgreSQL, Pyroscope, Jaeger, Loki, MSSQL, MySQL, OpenTSDB, dan Tempo. API Grafana mengonfirmasi hanya satu datasource yang dikonfigurasi dan tipenya Prometheus. Image khusus Kasir mengeluarkan delapan plugin tersebut dari filesystem runtime. |

Konfigurasi build berada di [Compose monitoring](../monitoring/compose.yaml), [Dockerfile tools Prometheus](../monitoring/Dockerfile.prometheus-tools), dan [Dockerfile Grafana](../monitoring/Dockerfile.grafana). [Workflow](../.github/workflows/container-security.yml) membangun dan memindai image yang dipakai Compose pada gate rilis.

Kelima image monitoring yang dipasang masing-masing melaporkan **0 High dan 0 Critical**. Total lintas severity adalah 2 untuk Blackbox Exporter, 2 untuk Pushgateway, 21 untuk Grafana, 6 untuk Alertmanager, dan 4 untuk Prometheus. Tiga probe Kasir lulus. Datasource Grafana berhasil meminta data ke Prometheus, UI Alertmanager mengembalikan HTTP 200, dan aset JavaScript UI Prometheus mengembalikan HTTP 200. [Hasil Trivy berdasarkan ID image aktif](trivy/monitoring-patched-20261201.json)

Saat rebuild Prometheus menggunakan checkout tanpa tag, Trivy menilai versi pseudo paket utama dan menandai CVE-2026-42154 pada dua binary. Tag modul upstream `v0.316.0` terbukti menunjuk commit yang sama dan berada di luar rentang terdampak. Dockerfile memverifikasi tag dan commit sebelum build. Scan final menggunakan metadata modul yang sesuai dan tidak menerapkan pengecualian CVE. [Advisory CVE-2026-42154](https://github.com/advisories/GHSA-8rm2-7qqf-34qm)

## Wazuh

### Verifikasi stack aktif setelah rollout

| Cakupan | High mentah sebelum → sesudah | Critical sebelum → sesudah | High yang berlaku sesudah |
|---|---:|---:|---:|
| Manager Wazuh | 210 → 1 | 10 → 0 | 0 |
| Dashboard Wazuh | 131 → 0 | 5 → 0 | 0 |
| Indexer Wazuh | 165 → 0 | 12 → 0 | 0 |
| 10 container Kasir dan monitoring | 0 → 0 | 0 → 0 | 0 |

Trivy memindai 13 image yang aktif sebelum rollout. Setelah rollout, tiga digest Wazuh yang berubah dipindai penuh kembali dan sepuluh digest lainnya dicocokkan dengan hasil scan awal. Satu High mentah Manager adalah CVE-2025-68388 pada Packetbeat. Scan terpisah menggunakan OpenVEX yang terikat pada digest Manager terpasang dan memverifikasi 0 High serta 0 Critical yang berlaku. [Scan sebelum rollout](trivy/active-images-crosscheck-20261201.json) · [Cross-check setelah rollout](trivy/active-images-patched-20261201.json) · [Advisory Packetbeat](https://github.com/advisories/GHSA-fj69-23m4-ccvv)

Sebelum rollout, proyek Compose sementara menjalankan ketiga digest tanpa port host atau volume produksi. Uji memeriksa TLS Indexer, proses analysisd, dan endpoint Dashboard terautentikasi. Satu event Suricata sintetis masuk melalui Manager dan Filebeat lalu ditemukan di Indexer. Skrip dijalankan sebagai root dari direktori Compose Wazuh agar bisa menyalin file konfigurasi dan sertifikat ke direktori sementara privat. [Skrip verifikasi integrasi](../ops/verify-wazuh-candidates.py)

Rollout pertama berhenti saat pencadangan antrean melewati batas waktu. Image vendor kembali aktif secara otomatis. Rollout kedua memvalidasi arsip 14 volume dan memasang overlay pada Compose aktif. Arsip ada di `/home/rey/wazuh-install/backups/wazuh-before-patch-20261201-200730`. Hanya feed CTI `queue/vd/feed` yang berukuran 13 GB dikecualikan dari arsip. Feed dan data lain tetap di volume aslinya. Arsip dari percobaan pertama tidak digunakan untuk rollback. [Overlay tiga digest terpasang](../monitoring/wazuh/compose.local-patched.yaml) · [Dokumentasi database Vulnerability Detection](https://documentation.wazuh.com/current/installation-guide/wazuh-server/index.html)

Setelah rollout, Indexer berstatus `green` dengan 9.174 alert terbaca. Filebeat lulus pemeriksaan koneksi TLS, aplikasi Wazuh merespons dengan autentikasi, dan HTTPS Kasir mengembalikan `{"status":"ok"}`. Profil Dashboard aktif tidak menyertakan impor peta. Bila perlu rollback image, nonaktifkan `docker-compose.override.yml` di direktori Compose Wazuh dan jalankan ulang Compose vendor dengan `--pull never`. Arsip dapat dipakai untuk prosedur restore terpisah bila diperlukan.

Tag rilis dan dispatch membangun resep Wazuh patched dan memasukkan hasil ketiga image ke job gabungan GitHub. Untuk Manager, jika scan mentah gagal, workflow bisa memakai OpenVEX setelah mencocokkan SHA-256 binary di image dengan bukti build, mengonfirmasi Filebeat ada di graf kompilasi dan Packetbeat absen, serta memastikan satu-satunya kemunculan advisory Packetbeat berada di binary Filebeat yang dinilai. Bukti berlaku hanya pada digest OCI yang dihasilkan. Bukti yang tidak cocok atau High/Critical lain tetap menggagalkan gate. Kedua laporan disimpan, termasuk advisory mentah dan status `not_affected` pada scan yang dinilai. [Workflow](../.github/workflows/container-security.yml) · [Penerbit bukti OpenVEX](../ops/write-wazuh-filebeat-vex.cjs)

Uji lokal pada digest Manager terpasang dan digest hasil rebuild masing-masing menghasilkan **1 High, 0 Critical pada scan mentah** dan **0 High, 0 Critical pada gate yang dinilai**. Uji negatif menolak digest scan salah, hash binary salah, graf yang memuat Packetbeat, dan advisory yang juga muncul pada binary lain. High lain tetap memblokir gate. Actionlint dan Checkov Dockerfile lulus. GitHub Actions pada commit terbaru dan promosi registry belum dijalankan. Paket yang didokumentasikan untuk Wazuh 4.14 tetap Filebeat-OSS 7.10.2. [Kompatibilitas Wazuh](https://documentation.wazuh.com/current/upgrade-guide/index.html)

Cross-check Trivy 0.77.0 pada digest Manager aktif memberikan hasil yang sama. Scan mentah berisi 1 High (CVE-2025-68388), sedangkan penilaian dengan OpenVEX khusus digest tersebut berisi 0 High dan 0 Critical.

### Ringkasan hasil akhir

| Kandidat Wazuh 4.14.9 | Critical mentah | High mentah | High berlaku | Gate mentah |
|---|---:|---:|---:|---|
| Manager dengan Filebeat hasil build | **0** | **1** | **0** | Gagal |
| Dashboard Node.js 22 tanpa peta impor | **0** | **0** | **0** | Lulus |
| Indexer dengan Java patched | **0** | **0** | **0** | Lulus |

Trivy memindai paket OS dan aplikasi pada ketiga image berdasarkan ID image. Masih ada 92 Medium, 25 Low, dan 1 Unknown lintas ketiga image Wazuh patched. [Scan mentah Manager](trivy/wazuh-manager-runtime-20261201.json) · [Scan Dashboard](trivy/wazuh-dashboard-node22-20261201.json) · [Scan Indexer](trivy/wazuh-indexer-java-deps-20261201.json)

### Penyelesaian High tersisa

Manager menjalankan dependensi Python yang dipasang dan divalidasi pada tahap build, lalu menghapus pip dari tahap runtime. Salinan setuptools 70.3.0 yang dibawa pip ikut terhapus. Uji startup terisolasi, konfigurasi analysisd, konfigurasi Filebeat, dan koneksi TLS baca-saja ke Indexer lulus. Instalasi dependensi integrasi Python perlu dilakukan saat build image.

Trivy mentah masih melaporkan CVE-2025-68388 pada modul `github.com/elastic/beats/v7`. Advisory Elastic menetapkan Packetbeat sebagai komponen terdampak. Dockerfile membangun `./filebeat` dan memakai `go list -deps` untuk menggagalkan build jika ada paket Packetbeat pada graf kompilasi. Scan VEX pada digest Manager menunjukkan 0 High dan 0 Critical serta tetap menampilkan CVE itu sebagai `not_affected` melalui `--show-suppressed`. Pengujian pada digest Manager sebelumnya membuktikan VEX tidak berlaku pada image lain. [Advisory Packetbeat](https://github.com/advisories/GHSA-fj69-23m4-ccvv) · [Bukti OpenVEX terikat digest](trivy/wazuh-manager-runtime-20261201.openvex.json)

Dashboard memakai Node.js 22 dengan `decode-uri-component` 0.5.1, `ip-address` 10.3.1, dan `js-cookie` 3.0.7. Build mengompilasi implementasi decoder yang diperbarui ke CommonJS bagi tiga pemanggil lama. Penyesuaian `ip-cidr` mempertahankan konversi angka dan menangani alamat tidak valid seperti sebelumnya. Uji fungsi paket dan setup 50 plugin inti lulus. Kandidat memakai profil tanpa impor peta. Bundle browser dan login Dashboard belum diuji end-to-end.

### Temuan sebelumnya

Compose Wazuh yang berjalan berasal dari `/home/rey/wazuh-install/wazuh-docker/single-node/docker-compose.yml` di Ubuntu WSL. Compose monitoring Kasir berada di dalam repositori ini. Kandidat Manager dibuat terpisah melalui [Dockerfile Manager](../monitoring/wazuh/Dockerfile.manager-candidate).

- **Python Manager.** Lokasinya di `/var/ossec/framework/python/lib/python3.10/site-packages/`, termasuk salinan dependensi di `pip/_vendor/`. Kandidat memperbarui PyJWT, anyio, certifi, msgpack, pyasn1, setuptools, urllib3, dan pip. Pemeriksaan `pip check` berhasil dan uji startup dilakukan dalam container tanpa jaringan serta tanpa volume aktif. Tersisa **1 High dan 0 Critical** pada Python. Salinan setuptools 70.3.0 yang masih ditandai tercatat di `pip/_vendor/vendor.txt`. Setuptools yang terpasang di environment utama menggunakan versi 84.1.0.
- **Filebeat Manager.** Lokasi binary adalah `/usr/share/filebeat/bin/filebeat`. Binary vendor Filebeat 7.10.2 memuat runtime Go lama dan dependensi seperti gRPC, x/net, dan x/crypto. Enam Critical pada binary tersebut masih muncul pada kandidat patch Python. Penggantian Filebeat memerlukan kompatibilitas dengan modul Wazuh, pipeline ingest, autentikasi, dan Indexer.
- **Indexer dan Dashboard.** Scan paket OS kandidat resmi 4.14.11 masing-masing melaporkan 0 temuan. Pengukuran ini mencakup paket Amazon Linux. Java dan Node.js masih memerlukan pemindaian aplikasi penuh.

Rilis Manager 4.14.11 resmi memiliki 283 temuan, termasuk 130 High dan 10 Critical. Kandidat patch Python memiliki **253 temuan, 114 High, dan 6 Critical**. Kandidat sengaja dipisahkan dari stack Wazuh aktif karena temuan Filebeat masih memblokir rilis. [Detail scan kandidat dan lokasi paket](trivy/wazuh-manager-candidate-20261201.json) · [Rilis Wazuh Docker](https://github.com/wazuh/wazuh-docker/releases)

### Scan ulang Wazuh aktif

| Komponen 4.14.9 | Cakupan lokal | High | Critical |
|---|---|---:|---:|
| Manager | Paket OS dan library aplikasi | 210 | 10 |
| Indexer | Paket OS | 70 | 0 |
| Dashboard | Paket OS | 70 | 0 |

Empat temuan Critical Python pada Manager aktif berasal dari `anyio` (CVE-2026-63374), `PyJWT` (CVE-2026-102268), dan dua salinan `certifi` (GHSA-6q48-6c7w-9gw2). Keenam Critical Filebeat pada tabel berikut muncul di Manager aktif dan kandidat. Sumber High pada OS Manager, Indexer, dan Dashboard mencakup OpenSSL dan paket RPM. Daftar per CVE menyertakan versi, lokasi yang dilaporkan Trivy dan digest image. [Temuan High dan Critical Wazuh aktif](trivy/wazuh-active-high-critical-20261201.json)

### Enam Critical pada kandidat Manager

| CVE | Paket | Versi pada Filebeat |
|---|---|---|
| CVE-2026-33186 | `google.golang.org/grpc` | 1.29.1 |
| CVE-2022-23806 | Go standard library | 1.14.12 |
| CVE-2023-24538 | Go standard library | 1.14.12 |
| CVE-2023-24540 | Go standard library | 1.14.12 |
| CVE-2024-24790 | Go standard library | 1.14.12 |
| CVE-2025-68121 | Go standard library | 1.14.12 |

### Kelompok High pada kandidat Manager

| Target | Paket | High |
|---|---|---:|
| Filebeat | Go standard library | 68 |
| Filebeat | `golang.org/x/crypto` | 15 |
| Filebeat | `golang.org/x/net` | 14 |
| Filebeat | `golang.org/x/text` | 5 |
| Filebeat | `google.golang.org/grpc` | 4 |
| Filebeat | `github.com/containerd/containerd` | 2 |
| Filebeat | `klauspost/compress`, `gogo/protobuf`, `sirupsen/logrus`, `docker/distribution`, dan `x/oauth2` | 5 total |
| Python | `setuptools` bawaan pip, CVE-2025-47273 | 1 |

RPM pada kandidat sudah versi `filebeat-7.10.2-2`, sama dengan paket yang dicantumkan Wazuh. Dokumentasi kompatibilitas menetapkan Filebeat-OSS 7.10.2 dan versi patch yang sama untuk seluruh komponen sentral. Penggantian binary atau upgrade stack memerlukan uji kompatibilitas sampai ke pipeline ingest dan pencarian event. [Daftar paket Wazuh](https://documentation.wazuh.com/current/installation-guide/packages-list.html) · [Panduan kompatibilitas Wazuh](https://documentation.wazuh.com/current/upgrade-guide/index.html)

### Patch kandidat yang mempertahankan Wazuh 4.14.9

Saya membangun ketiga kandidat dari digest image Wazuh 4.14.9 dan menerapkan paket Amazon Linux `2023.12.20261120`. Resep mengecualikan RPM Wazuh dan Filebeat dari upgrade. Kandidat Manager juga memakai patch Python terpin yang sama dengan kandidat 4.14.11. [Resep Dockerfile](../monitoring/wazuh/Dockerfile.os-candidate) · [Pengelolaan versi Amazon Linux 2023](https://docs.aws.amazon.com/linux/al2023/ug/deterministic-upgrades.html)

| Kandidat | Hasil scan dan verifikasi |
|---|---|
| Manager OS dan Python | **210 → 114 High**, **10 → 6 Critical** pada scan penuh. Target OS 0 temuan. Startup terisolasi, pemeriksaan konfigurasi analysisd, dan `pip check` lulus. Filebeat tetap versi 7.10.2 dan masih membawa 6 Critical. |
| Indexer OS | **70 → 0 High OS**, 0 Critical OS. Bundled Java berjalan. Scan penuh Java belum selesai pada batas waktu lokal, sehingga cakupan terverifikasi terbatas pada OS. |
| Dashboard OS dan Node.js | **70 → 0 High OS**. Scan penuh awal kandidat OS menemukan 61 High dan 5 Critical pada library Node.js. Setelah upgrade `handlebars` ke 4.7.10, `proxy-addr` ke 2.0.8, dan `tar` ke 7.5.19, hasil penuh turun menjadi **60 High dan 1 Critical**. Import dan uji fungsi dasar paket lulus pada Node bawaan Dashboard. |

Critical Dashboard tersisa adalah CVE-2026-85061 di `plugins/customImportMapDashboards/node_modules/maplibre-gl/package.json`. Versi terpasang 2.4.0 dan versi perbaikan dilaporkan mulai 6.4.1. Kenaikan versi mayor ini memerlukan rebuild dan pengujian plugin. Kandidat masih tertahan oleh gate rilis. Stack aktif telah diperiksa dan koneksi Filebeat ke Indexer lulus. [Bukti OS dan Manager](trivy/wazuh-os-patch-20261201.json) · [Dashboard sebelum patch paket Node](trivy/wazuh-dashboard-patched-full-20261201.json) · [Dashboard sesudah patch paket Node](trivy/wazuh-dashboard-os-node-patched-20261201.json)

### Dashboard untuk demo tanpa peta impor

Kandidat `dashboard-without-imported-maps-candidate` memakai perintah resmi OpenSearch untuk menghapus plugin `customImportMapDashboards` beserta salinan `maplibre-gl` 2.4.0 dan bundle plugin. CLI OpenSearch Dashboards 2.19.6 berjalan dan server mencapai tahap setup 50 plugin, termasuk `wazuh`, `wazuhCore`, dan `wazuhCheckUpdates`, dalam container tanpa jaringan. Integrasi kandidat dengan Indexer belum diuji.

Pemindaian penuh Trivy pada ID image `sha256:6fcf37c1d23e8bff308223634cbf4d241455ddab86d4847c4e4180c90310cf0e` menghasilkan **60 High dan 0 Critical**. CVE-2026-85061 hilang dari hasil scan tanpa pengecualian. Gate tetap gagal karena 60 High. Kemampuan mengimpor peta absen dari kandidat. Dashboard aktif dan profil kandidat dengan fitur peta tetap tersedia. [Bukti scan Dashboard tanpa peta impor](trivy/wazuh-dashboard-no-imported-maps-20261201.json) · [Manajemen plugin OpenSearch Dashboards](https://docs.opensearch.org/latest/install-and-configure/install-dashboards/plugins/)

### Filebeat Manager dengan Go dan gRPC yang diperbarui

Kandidat mengganti `/usr/share/filebeat/bin/filebeat` dengan hasil build revisi Elastic `aacf9ecd9c494aa0908f61fbca82c906b16562a8`, revisi yang dilaporkan paket Filebeat-OSS 7.10.2-2 bawaan Wazuh. Build memakai Go 1.27.3 dan gRPC 1.79.3. Paket RPM, konfigurasi, dan modul Wazuh berasal dari base Manager 4.14.9 yang sudah dipatch. [Resep build Filebeat](../monitoring/wazuh/Dockerfile.filebeat-candidate) · [Revisi source Filebeat](https://github.com/elastic/beats/commit/aacf9ecd9c494aa0908f61fbca82c906b16562a8)

Pemindaian penuh Trivy pada kandidat turun dari **114 ke 30 High** dan **6 ke 0 Critical** tanpa pengecualian temuan. Filebeat lulus `test config` dalam container tanpa jaringan dan `test output` ke Indexer aktif dengan verifikasi sertifikat dan mount baca-saja. Pengujian output hanya memeriksa koneksi. Pipeline pengiriman dan penyimpanan event kandidat belum diuji. Gate tetap gagal karena 30 High, dan Filebeat vendor masih digunakan oleh stack aktif. [Bukti scan Manager dengan Filebeat hasil build](trivy/wazuh-manager-filebeat-20261201.json)

### Scan ulang setelah patch High tambahan

| Kandidat | High sebelum patch tambahan | High terbaru | Critical terbaru | High yang tersisa |
|---|---:|---:|---:|---|
| Manager dengan Filebeat hasil build | 30 | **2** | **0** | CVE-2025-47273 pada `pkg_resources` bawaan pip dan CVE-2025-68388 pada source Filebeat 7.10.2 |
| Dashboard tanpa peta impor | 60 | **6** | **0** | `basic-ftp`, tiga salinan `decode-uri-component`, `ip-address` 6.x, dan `js-cookie` |

Filebeat memakai gRPC 1.83.2 dan containerd 1.7.33. Kandidat Manager kembali lulus pemeriksaan konfigurasi dan koneksi TLS baca-saja. Kandidat Dashboard memakai patch paket Node.js yang mempertahankan lini mayor paket yang ditargetkan dan kembali mencapai setup 50 plugin. Pembaruan `basic-ftp` ke 6.2.4 kemudian menurunkan Dashboard dari 6 ke **5 High** dengan Critical tetap **0**. Pemeriksaan API FTP yang dipakai plugin keamanan dan startup plugin Dashboard lulus. Kedua image tetap tertahan gate karena temuan High yang tersisa. [Bukti Manager](trivy/wazuh-manager-filebeat-deps-20261201.json) · [Dashboard setelah patch lini mayor yang sama](trivy/wazuh-dashboard-deps-20261201.json) · [Dashboard setelah patch FTP](trivy/wazuh-dashboard-final-20261201.json)

### Pemindaian penuh Java Indexer

Pemindaian penuh pada kandidat Indexer yang baru dipatch paket OS menemukan **95 High dan 12 Critical** di Java. Temuan Critical berada di `netty-handler` (5 salinan), `bc-fips` (2), `bcprov-jdk15to18` (3 temuan), dan `bcprov-jdk18on` (2). [Bukti scan Indexer sebelum patch Java](trivy/wazuh-indexer-full-20261201.json)

Kandidat `indexer-java-patched` mengganti JAR Netty ke lini 4.1.139.Final, Bouncy Castle FIPS ke 2.1.3, dan Bouncy Castle Java ke 1.85. Build mengunduh JAR dari Maven Central dan memverifikasi checksum SHA-256 yang disimpan di repositori. Pemindaian penuh menghasilkan **61 High dan 0 Critical** tanpa pengecualian temuan. Indexer menjalankan cluster single-node dalam container tanpa jaringan, port, atau volume stack aktif. `_cluster/health` merespons tanpa timeout pada uji konfigurasi minimal. Uji terpisah dengan plugin keamanan aktif dan sertifikat sementara berhasil memverifikasi TLS dan mendapat HTTP 503 karena indeks keamanan belum diinisialisasi. [Bukti scan Indexer setelah patch Java](trivy/wazuh-indexer-java-patched-20261201.json) · [Rilis Netty 4.1](https://netty.io/news/2026/08/06/4-1-137-Final.html) · [Advisory Bouncy Castle](https://github.com/advisories/GHSA-9pwp-9qqc-pr26)

Pembaruan tambahan pada Jackson, Guava, HttpCore, JLine, jsoup, lz4-java, dan Snappy menutup 61 High Indexer. Trivy dan reporter gate menerima image akhir dengan **0 High dan 0 Critical**. Cluster single-node dan verifikasi TLS dengan plugin keamanan aktif lulus lagi pada digest akhir. [Bukti scan akhir Indexer](trivy/wazuh-indexer-java-deps-20261201.json)

### Otomatisasi

Tag rilis dan dispatch manual memindai image monitoring dan Wazuh yang dibangun dari resep deployment. [Program laporan Trivy](../ops/report-trivy-release.cjs) memverifikasi ID image, mengelompokkan hasil di GitHub Job Summary, dan menghasilkan satu rekaman per CVE dengan target, path, versi terpasang, dan versi perbaikan jika tersedia. Gate memblokir setiap High atau Critical yang berlaku dan menyimpan artefak scan ketika job gagal.

Dispatch manual juga menjalankan assessment kandidat Manager secara terpisah. Job itu membangun resep patch, menguji startup tanpa jaringan atau volume deployment, lalu menjalankan scan dan gate yang sama untuk kandidat. Assessment tidak menerapkan image ke stack demo. Gate rilis tetap memakai hasil pemindaian image deployment.

Matriks rilis 4.14.9 membangun Manager dengan Filebeat hasil build dan memeriksa konfigurasi sebelum pemindaian. Matriks juga memindai Indexer dan Dashboard tanpa fitur peta impor. Gate High/Critical memeriksa digest image dan menyimpan artefak terpisah untuk setiap komponen. Workflow lulus Actionlint lokal.

Verifikasi lokal membuktikan bahwa reporter menerima Prometheus patched dengan 0 High/Critical, menolak kandidat Wazuh dengan 114 High dan 6 Critical, dan menolak ID image yang tidak cocok serta scan tanpa target. Workflow lulus Actionlint dan belum dieksekusi di GitHub untuk perubahan ini.
