# Remediasi image monitoring dan Wazuh

Lingkungan Docker Desktop lokal, 1 Desember 2026. Gate rilis tetap memblokir High dan Critical. Hasil kandidat dibedakan dari image yang dipasang.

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

Compose Wazuh yang berjalan berasal dari `/home/rey/wazuh-install/wazuh-docker/single-node/docker-compose.yml` di Ubuntu WSL. Compose monitoring Kasir berada di dalam repositori ini. Kandidat Manager dibuat terpisah melalui [Dockerfile Manager](../monitoring/wazuh/Dockerfile.manager-candidate).

- **Python Manager.** Lokasinya di `/var/ossec/framework/python/lib/python3.10/site-packages/`, termasuk salinan dependensi di `pip/_vendor/`. Kandidat memperbarui PyJWT, anyio, certifi, msgpack, pyasn1, setuptools, urllib3, dan pip. Pemeriksaan `pip check` berhasil dan uji startup dilakukan dalam container tanpa jaringan serta tanpa volume aktif. Tersisa **1 High dan 0 Critical** pada Python. Salinan setuptools 70.3.0 yang masih ditandai tercatat di `pip/_vendor/vendor.txt`. Setuptools yang terpasang di environment utama menggunakan versi 84.1.0.
- **Filebeat Manager.** Lokasi binary adalah `/usr/share/filebeat/bin/filebeat`. Binary vendor Filebeat 7.10.2 memuat runtime Go lama dan dependensi seperti gRPC, x/net, dan x/crypto. Enam Critical pada binary tersebut masih muncul pada kandidat patch Python. Penggantian Filebeat memerlukan kompatibilitas dengan modul Wazuh, pipeline ingest, autentikasi, dan Indexer.
- **Indexer dan Dashboard.** Scan paket OS kandidat resmi 4.14.11 masing-masing melaporkan 0 temuan. Pengukuran ini mencakup paket Amazon Linux. Java dan Node.js masih memerlukan pemindaian aplikasi penuh.

Rilis Manager 4.14.11 resmi memiliki 283 temuan, termasuk 130 High dan 10 Critical. Kandidat patch Python memiliki **253 temuan, 114 High, dan 6 Critical**. Kandidat sengaja dipisahkan dari stack Wazuh aktif karena temuan Filebeat masih memblokir rilis. [Detail scan kandidat dan lokasi paket](trivy/wazuh-manager-candidate-20261201.json) · [Rilis Wazuh Docker](https://github.com/wazuh/wazuh-docker/releases)
