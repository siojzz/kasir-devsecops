# Audit rubrik Kasir DevSecOps 2.1-5.3

Audit 4 Desember 2026 pada checkout `kasir-devsecops-terbaru`, branch `fix/devsecops-hardening`, commit `11743b1`, dan branch integrasi yang menerima PR #18. Skor di bawah adalah estimasi berdasarkan rubrik. Angka 4 diberikan untuk kontrol yang berfungsi dengan bukti pelaksanaan. Angka 3 diberikan untuk kontrol yang sudah diterapkan tetapi memiliki celah penting pada lingkungan aktif atau rilis. Angka 5 memerlukan bukti kematangan seperti continuous compliance dan isolasi atau pemulihan yang teruji lebih luas.

## Penilaian

| Poin | Bobot | Skor / 5 | Terbobot | Bukti | Kekurangan |
|---|---:|---:|---:|---|---|
| 2.1 SAST | 10% | 4 | 0,40 | Semgrep memakai ruleset JavaScript, TypeScript, dan OWASP Top 10. Job sumber lulus pada push dan PR #18. | Belum ada bukti gate pada branch default. |
| 2.2 SCA | 8% | 4 | 0,32 | `npm audit` berjalan pada lockfile backend dan frontend. Temuan High atau Critical menggagalkan job. | Belum ada SBOM atau inventaris dependensi berkelanjutan yang diaudit. |
| 2.3 Secrets | 7% | 3 | 0,21 | Gitleaks lulus. Staging memakai file rahasia dan backend mendukung Docker secrets. | Backend aktif dibuat tanpa `docker-compose.secrets.yml`. Penggunaan penyimpanan rahasia dan rotasi pada deployment aktif belum dibuktikan. |
| 3.1 Image scanning | 5% | 3 | 0,15 | Run push `11743b1` memiliki 13 artifact Trivy dan semua gate image lulus. Build backend memisahkan tahap dependensi dan runtime. | Run branch integrasi menemukan 15 High dan 1 Medium pada `tar` Dashboard. Pipeline belum mempublikasikan image ke registry. |
| 3.2 IaC dan hardening | 5% | 4 | 0,20 | Checkov lulus. Audit Ansible diulang dan mencatat `ok=15 changed=0 failed=0`. | Audit host untuk kontrol CIS yang relevan masih diperlukan. |
| 3.3 Network dan least privilege | 10% | 4 | 0,40 | Jaringan DB internal. Backend dan DB tidak mempublikasikan port. Koneksi backend memakai `kasir_runtime`, bukan superuser, tanpa hak membuat DB atau role. Semua profil Windows Firewall aktif dengan default inbound Block. | Aturan firewall khusus layanan, uji akses dari luar host, dan kebijakan cloud jika dipakai belum diverifikasi. |
| 4.1 Security quality gates | 10% | 4 | 0,40 | Dashboard merah membuat `Required security checks` ikut merah. Run yang lulus dan PR #18 juga tersedia. | GitHub melaporkan `main` tidak terlindungi. PR #18 masuk ke `feature/devsecops-security-pipeline`, bukan `main`. |
| 4.2 DAST dan dynamic testing | 10% | 4 | 0,40 | `Isolated staging checks` lulus. GitHub menjalankan ZAP Baseline pasif dan skrip staging menguji HTTPS, sesi, RBAC, CSRF, checkout, dan restore. | Cakupan ZAP terautentikasi belum dibuktikan. Tes endpoint terautentikasi berasal dari skrip aplikasi yang terpisah. |
| 4.3 Efisiensi pipeline | 5% | 4 | 0,20 | Cache npm dan matriks paralel. Dua push attempt pada commit yang sama selesai dalam 6 menit 12 detik dan 8 menit 26 detik. PR #18 selesai 2 menit 28 detik dengan cakupan berbeda. | Dua sampel push belum cukup untuk p95 yang representatif. |
| 5.1 SIEM | 10% | 4 | 0,40 | Event `KASIR_DEMO_MANUAL_112802` ada di indeks Wazuh dengan rule 86601. Uji audit PostgreSQL berhasil di staging. | Audit PostgreSQL masuk melalui ekspor batch staging. Ingest audit aplikasi otomatis dan terus-menerus belum dibuktikan. |
| 5.2 Monitoring dan eskalasi | 10% | 4 | 0,40 | Alert sintetis `KasirContainerDown` terbukti Firing dan Resolved di webhook maupun Wazuh, dengan rule 100702 dan 100704. Grafana dan tiga metrik status container dipulihkan dan diperiksa ulang. | Kolektor Windows perlu dijalankan kembali setelah restart. Kanal penerima manusia dan pengakuan insiden belum dibuktikan. |
| 5.3 Incident response dan rollback | 5% | 4 | 0,20 | Staging membuktikan rollback konfigurasi dan restore. Audit ini juga menjalankan playbook kandidat image di jaringan internal terisolasi. HTTP dan PostgreSQL lulus, ID backend aktif tetap sama. | Peralihan antarversi pada stack rilis belum dieksekusi. |
| **Jumlah** | **95%** |  | **3,68 / 4,75** | **77,5 / 100 untuk cakupan 2.1-5.3** | Estimasi, bukan nilai resmi. |

## Bukti yang diperiksa

- [Push hijau `11743b1`, attempt 2](https://github.com/siojzz/kasir-devsecops/actions/runs/46826180945) dan [PR #18](https://github.com/siojzz/kasir-devsecops/actions/runs/47033155680).
- [Log tes dan scan sumber](https://github.com/siojzz/kasir-devsecops/actions/runs/46826180945/job/143300032599) mencatat 25 tes backend, npm audit tanpa temuan, Semgrep 0 temuan, dan Gitleaks tanpa kebocoran.
- Audit npm lokal ulang pada 4 Desember 2026 menghasilkan 0 temuan pada lockfile backend dan frontend.
- [Log Checkov](https://github.com/siojzz/kasir-devsecops/actions/runs/46826180945/job/143300033113) mencatat 935 pemeriksaan Dockerfile lulus, 12 dilewati, dan 2 pemeriksaan Ansible lulus. Gagal 0 untuk kedua framework.
- [Log staging](https://github.com/siojzz/kasir-devsecops/actions/runs/46826180945/job/143300032993) mencatat 0 High dari ZAP pasif dan 3 jenis alert. Rollback konfigurasi dan checkout pada run tersebut lulus dalam 19 detik. Pengujian yang terdokumentasi di laporan lokal mencatat sekitar 8-9 detik.
- [Push setelah merge di branch integrasi](https://github.com/siojzz/kasir-devsecops/actions/runs/47034449585). Job Dashboard dan gate akhir gagal, sementara SAST, SCA, secrets, Checkov, staging, dan 12 job image lainnya lulus.
- [Artifact Trivy Dashboard yang gagal](https://github.com/siojzz/kasir-devsecops/actions/runs/47034449585/artifacts/15685756271). Temuan berada pada `usr/share/wazuh-dashboard/node_modules/tar/package.json`, versi `7.5.21`. Versi perbaikan paling tinggi yang disebut artifact adalah `8.0.2`.
- [Laporan uji staging terdahulu](remediasi-devsecops-20261201.md) melengkapi bukti DAST, SIEM, alerting, dan pemulihan.

## Verifikasi runtime tambahan

```text
PostgreSQL role    kasir_runtime
Superuser          false
Create DB/role     false / false
Audit INSERT       true
Audit DELETE       false
DB Docker network  Internal=true
Backend/DB ports   {} / {}
Ansible hardening  ok=15 changed=0 failed=0
Kandidat rollback  ok=15 changed=3 failed=0 (hanya stack uji)
Kasir API          {"status":"ok"}
```

## Remediasi yang ditambahkan saat audit

- Image kandidat Wazuh Dashboard memakai `tar@8.1.2` setelah runtime Node.js 22 dipasang. Smoke test build membuat dan mengekstrak arsip biasa untuk memeriksa API yang dipakai Dashboard. Pemindaian awal setelah pembaruan `tar` menutup temuan pada paket itu dan mengungkap tiga temuan High serta tiga Medium pada tiga salinan `dompurify`. Ketiganya diperbarui ke `3.5.0`. [Rilis perbaikan node-tar](https://github.com/isaacs/node-tar/releases/tag/v8.0.2)
- Digest kandidat Dashboard `sha256:49b73774642a0581aa5da879f947617d751f4432cb53c361f2607efb674b8fdb` menghasilkan 0 temuan tanpa filter. Checkov pada Dockerfile yang diubah mencatat 314 lulus, 0 gagal, 3 pengecualian terdokumentasi.
- Digest Dashboard tersebut lulus autentikasi TLS dan integrasi staging dengan Manager dan Indexer. Event Suricata sintetis dan audit Kasir terindeks. Untuk audit Kasir yang dikirim dengan batch, pengindeksan teramati setelah 10,1 detik.
- Scan awal pada Suricata lama menemukan 3 Medium pada `libmodulemd 2.13.0-2.el9`. Rebuild memakai Dockerfile rilis yang sama dan mengambil RPM vendor `2.13.0-3.el9_9`. Kandidat berhasil menjalankan `suricata -V` dan scan ulang menghasilkan 0 temuan.
- Pemindaian lokal final mencatat **13 digest image, 0 temuan** pada database Trivy per 4 Desember 2026 pukul 14.08 WIB. Bukti mencakup kandidat Dashboard dan Suricata baru serta 11 digest image rilis yang dipindai ulang. Patch Dashboard masih lokal. Run branch integrasi tetap memakai commit sebelumnya. [Hasil scan 13 image](trivy/audit-rilis-20261204.json)
- Setelah Docker dimulai, provisioning Grafana dan kolektor metrik Windows dipulihkan. Prometheus kembali menerima status tiga container Kasir.

Prioritas berikutnya adalah mengulangi gate rilis pada branch integrasi setelah patch dan scan baru, mewajibkan pemeriksaan yang disepakati sebelum merge, lalu menutup bukti pemakaian secrets, audit CIS, dan aturan firewall pada lingkungan penilaian.
