# PRD Aplikasi Kasir DevSecOps YDP 2026

**Versi 0.1 · 1 Desember 2026 · Draf untuk review tim**

Rancangan awal ini menjadi baseline penilaian. Status terbaru tercatat pada [laporan remediasi](../reports/remediasi-devsecops-20261201.md).

## 1. Tujuan dan ruang lingkup

Aplikasi kasir membantu petugas mencatat penjualan dengan stok dan total yang konsisten. Admin mengelola katalog dan akun kasir serta meninjau laporan penjualan. Tim DevSecOps menjaga agar perubahan dapat diuji, dirilis dengan kontrol keamanan, dipantau, dan dipulihkan. Dosen penilai dapat menelusuri setiap kriteria rubrik ke konfigurasi, hasil uji, dan bukti demonstrasi.

Baseline implementasi adalah [kasir-devsecops-terbaru](../) yang memuat frontend, backend, database, pipeline, dan operasi. Acuan penilaian adalah sheet **Rubrik Penilaian DevSecOps**, baris 5–26, pada workbook Rubrik Penilaian DevSecOps YDP 2026.

Rilis yang direncanakan mencakup autentikasi, katalog, stok, akun kasir, transaksi, riwayat, laporan, audit, dan operasi deployment berbasis Docker Compose. Integrasi payment gateway, akuntansi eksternal, dan pengelolaan banyak cabang berada di luar cakupan rilis ini.

## 2. Pengguna dan kriteria penerimaan produk

| ID | Pengguna | Kebutuhan | Kriteria penerimaan |
|---|---|---|---|
| FR-01 | Admin, Kasir | Masuk dan keluar dengan sesi aman | Kredensial valid menghasilkan sesi sesuai peran. Permintaan tanpa sesi ke rute terlindungi ditolak. Logout mengakhiri sesi dan permintaan yang mengubah data memerlukan pemeriksaan CSRF sesuai rute. |
| FR-02 | Admin | Kelola produk, kategori dan stok | Perubahan valid tersimpan dan tampil pada katalog. Stok tetap konsisten dan perubahan administratif dibatasi oleh peran. |
| FR-03 | Admin | Kelola akun kasir | Admin dapat mendaftarkan, mengubah, dan menonaktifkan akun kasir. Akun nonaktif gagal masuk. Perubahan akun dapat ditelusuri melalui audit. |
| FR-04 | Kasir | Catat penjualan dan kurangi stok | Server menghitung total dari data produk. Penjualan dan stok berubah dalam satu transaksi database. Stok yang tidak cukup menggagalkan seluruh transaksi. Pengulangan permintaan dengan kunci dan isi yang sama menghasilkan satu penjualan. |
| FR-05 | Kasir, Admin | Lihat riwayat dan detail transaksi | Kasir hanya melihat transaksi miliknya. Admin dapat melihat seluruh transaksi. Filter dan pengenal transaksi divalidasi oleh backend. |
| FR-06 | Admin | Lihat ringkasan penjualan | Laporan menerima rentang tanggal yang sah dan totalnya cocok dengan transaksi pada periode yang sama. Akses kasir ditolak. |
| FR-07 | Operator | Temukan gangguan dan pulihkan layanan | Health check, dashboard, dan jalur alert dapat ditunjukkan pada lingkungan demo. Pemulihan atau rollback diverifikasi dengan health check dan transaksi uji setelah layanan pulih. |

## 3. Arsitektur dan alur SDLC

```mermaid
flowchart LR
    U[Admin dan Kasir] -->|HTTPS| F[NGINX dan React]
    F -->|API melalui app_net| A[Node.js dan Express]
    A -->|database_net internal| D[(PostgreSQL)]
    A -->|syslog| W[Wazuh SIEM]
    F -->|syslog| W
    D -->|syslog| W
    S[Suricata] -.->|Log IDS melalui volume bersama| W
    P[Prometheus dan Blackbox Exporter] -->|Probe| F
    P --> G[Grafana]
    P --> M[Alertmanager]
    M --> B[Webhook bridge]
    B -->|syslog| W
```

- **Aplikasi.** [React dan Vite](../frontend/) menyajikan UI. [NGINX](../nginx/default.conf) menjadi titik masuk. [Express](../backend/src/server.js) menangani autentikasi, katalog, penjualan, laporan, dan health check.
- **Data.** [Migrasi database](../database/migrations/) mencakup akun dan sesi, audit, produk, transaksi, serta pencatatan permintaan penjualan untuk idempotensi. Peran runtime diatur lewat [skrip SQL](../database/scripts/setup-runtime-role.sql).
- **Deployment.** [Compose utama](../docker-compose.yml) mengatur layanan dan jaringan. [Overlay hardening](../docker-compose.hardened.yml) memilih image PostgreSQL hardened. [Compose monitoring](../monitoring/compose.yaml) mengatur komponen pemantauan. Penerimaan deployment memerlukan bukti konfigurasi efektif pada host demo.
- **Alur target.** Desain dan threat modeling → perubahan melalui PR → tes serta pemindaian kode, dependensi, rahasia, IaC, dan image → persetujuan berdasarkan hasil gate → deploy image yang sama ke staging → verifikasi fungsional dan keamanan runtime → rilis → pantau, triase, pulihkan, dan catat tindak lanjut.

## 4. Threat model

Batas kepercayaan berada di browser ke NGINX, NGINX ke API, API ke database, CI ke lingkungan rilis, serta layanan pengirim log ke SIEM. Aset utama meliputi kredensial, sesi, transaksi, stok, audit trail, dan artefak rilis.

| ID | STRIDE | Ancaman dan dampak | Mitigasi dan bukti penerimaan |
|---|---|---|---|
| TM-01 | Spoofing | Pengambilalihan akun atau sesi memungkinkan tindakan atas nama kasir atau admin. | Rate limit login, hashing kata sandi, kebijakan cookie sesi, dan pemeriksaan CSRF. Tunjukkan login, logout, serta penolakan sesi kedaluwarsa atau tidak valid. |
| TM-02 | Tampering | Perubahan harga atau pengiriman ulang transaksi membuat total, stok, atau jumlah transaksi keliru. | Hitung total di server, gunakan transaksi database dan idempotensi. Tunjukkan stok sebelum dan sesudah, termasuk saat permintaan diulang. |
| TM-03 | Repudiation | Perubahan akun atau transaksi sulit ditelusuri. | Simpan aktor, aksi, objek, dan hasil dalam audit trail. Cocokkan satu aksi demo dengan rekaman audit. |
| TM-04 | Information disclosure | Riwayat kasir lain atau rahasia deployment terekspos. | Terapkan filter kepemilikan di server, segmentasi database, dan penyimpanan rahasia terkelola. Tunjukkan hasil uji akses antarperan serta konfigurasi tersamarkan. |
| TM-05 | Denial of service | Gangguan backend, database, atau kehabisan sumber daya menghentikan penjualan. | Health check, pemantauan ketersediaan dan kapasitas, backup, serta playbook pemulihan. Ukur waktu deteksi dan pemulihan melalui latihan yang terkontrol. |
| TM-06 | Elevation of privilege | Pengguna kasir mendapat izin admin atau proses aplikasi mendapat akses database berlebih. | Terapkan RBAC di API, peran database runtime terbatas, dan container non-root bila didukung. Buktikan penolakan aksi administratif dan verifikasi grant efektif. |
| TM-07 | Tampering | Dependensi atau image berisiko masuk ke rilis dan memengaruhi layanan. | Audit dependensi dan image, identifikasi image dengan digest, dan kaitkan hasil gate dengan artefak yang dideploy. Tunjukkan jejak dari commit sampai digest. |

## 5. Matriks penerimaan rubrik

Status awal di bawah berdasarkan artefak lokal. Bukti akhir memerlukan konfigurasi efektif dan hasil eksekusi yang dapat ditelusuri. Bobot dipertahankan sesuai workbook. Jumlah bobot **125%** dan total **6,25** pada workbook berasal dari nilai 5 yang terisi di setiap kriteria. Konfirmasi cara normalisasi dengan penilai sebelum menghitung nilai proyek.

| ID · Baris | Kriteria | Bobot | Kondisi baseline | Kriteria penerimaan dan bukti |
|---|---|---:|---|---|
| 1.1 · 5 | Application design | 5% | PRD ini merujuk kode aplikasi, migrasi dan Compose. | Review arsitektur, alur checkout, model data dan SDLC. Cocokkan diagram dengan konfigurasi efektif dan walkthrough UI/API. |
| 1.2 · 6 | Threat modeling | 10% | Model STRIDE berada di §4. | Review batas kepercayaan, ancaman, mitigasi dan risiko tersisa. Rekam diagram threat model serta kaitkan temuan dengan bukti uji atau tiket. |
| 2.1 · 8 | SAST | 10% | Workflow lokal memuat Trivy dan Checkov. Job SAST aplikasi belum ditemukan. | Pindai kode aplikasi otomatis pada PR dan push dengan aturan keamanan yang relevan. Arsipkan konfigurasi, pemetaan aturan, dan hasil job pada SHA yang dinilai. |
| 2.2 · 9 | SCA | 8% | Lockfile frontend/backend dan pemindaian image tersedia. Audit dependensi aplikasi tersendiri belum ditemukan pada workflow. | Audit kedua lockfile otomatis, catat paket, versi, tingkat keparahan dan tindak lanjut. Sertakan hasil sebelum dan sesudah pembaruan dependensi jika ada. |
| 2.3 · 10 | Secrets management dan detection | 7% | Contoh konfigurasi lingkungan tersedia. Job secret scanning dan penggunaan penyimpanan terkelola perlu dibuktikan. | Pindai repositori dan buktikan rahasia berasal dari penyimpanan terkontrol saat deployment. Sertakan bukti penolakan dari fixture aman dan konfigurasi yang telah disamarkan. |
| 3.1 · 12 | Container image scanning | 5% | Trivy membangun dan memindai tiga image di CI. Dockerfile aplikasi memakai build multistage dan runtime non-root. Bukti publikasi registry belum ada di workflow tersebut. | Arsipkan hasil scan frontend, backend, dan database. Buktikan registry hanya menerima digest yang sudah lolos gate. Tampilkan perbandingan baseline dan image setelah hardening. |
| 3.2 · 13 | IaC security dan hardening | 5% | Checkov memindai Dockerfile dan playbook Ansible. Playbook audit hardening tersedia. | Kaitkan pemeriksaan statis dan audit runtime dengan kontrol CIS yang relevan. Sertakan hasil, perbaikan dan alasan untuk kontrol yang tidak berlaku. |
| 3.3 · 14 | Network dan cloud security | 10% | Compose mendefinisikan isolasi jaringan database, binding loopback untuk frontend, peran DB runtime, dan Suricata. | Tunjukkan topologi, firewall efektif, batas akses tiap layanan, izin minimum database, serta satu event IDS yang diterima. Verifikasi kontrol cloud apabila deployment menggunakannya. |
| 4.1 · 16 | Quality gates dan fail-fast | 10% | [Workflow](../.github/workflows/container-security.yml) hanya dipicu push ke satu branch. High dilaporkan dan Critical memicu kegagalan gate Trivy. | Buktikan job wajib pada PR dan perubahan yang dirilis. Temuan High atau Critical harus menggagalkan gate dan menghentikan promosi. Sertakan run gagal dan run yang lolos setelah perbaikan. |
| 4.2 · 17 | DAST dan dynamic testing | 10% | Tes API lokal tersedia. Job DAST staging belum ditemukan. | Jalankan pemeriksaan keamanan runtime di staging sebelum promosi. Arsipkan cakupan, hasil, keputusan gate dan hasil verifikasi setelah perbaikan. |
| 4.3 · 18 | Efisiensi pipeline | 5% | Scan image memakai matriks paralel dan volume cache pada runner. Belum ada baseline durasi. | Catat p50/p95 dari sedikitnya 10 run yang sebanding, durasi per tahap serta cold/warm cache. Target awal p95 jalur PR ≤15 menit sambil mempertahankan cakupan gate. |
| 5.1 · 20 | Centralized logging dan SIEM | 10% | Compose memakai syslog, tersedia decoder/rule Wazuh dan integrasi log Suricata melalui volume bersama. | Telusuri log layanan, event keamanan dan audit aplikasi sampai indeks SIEM. Data audit di PostgreSQL memerlukan bukti jalur pengiriman bila diklaim terpusat. |
| 5.2 · 21 | Real-time monitoring dan alerting | 10% | Prometheus, Blackbox, Grafana, Alertmanager dan webhook bridge didefinisikan. | Simulasikan gangguan layanan pada staging. Tunjukkan perubahan panel, alert firing dan resolved, penerimaan oleh SIEM, serta catatan eskalasi operator. |
| 5.3 · 22 | Incident response dan rollback | 5% | Tersedia playbook recovery, uji kandidat dan rollback backend. Rollback produksi memerlukan konfirmasi operator sebelum playbook menjalankan langkah otomatis. | Jalankan latihan pemulihan dan rollback di staging. Simpan log playbook, identitas image sebelum/sesudah, hasil health check, hasil transaksi uji, dan waktu pulih. |
| 6.1 · 24 | Dokumen perancangan sistem | 5% | PRD draf tersedia. | Maksimal minggu 6, serahkan rancangan sistem dan threat model yang direview melalui LMS. Simpan tanda terima. |
| 6.2 · 25 | Demo aplikasi | 5% | Modul aplikasi dan konfigurasi operasi tersedia untuk dipersiapkan. | Maksimal minggu 11, presentasikan alur Admin/Kasir, hasil gate, dashboard, alert, dan pemulihan. Simpan materi atau rekaman presentasi. |
| 6.3 · 26 | Dokumen paper publikasi | 5% | Paper merupakan keluaran proyek yang perlu disusun. | Maksimal minggu 14, kumpulkan paper melalui LMS dengan metode, hasil pengukuran, perbandingan sebelum/sesudah, dan keterbatasan. Simpan tanda terima. |

## 6. Target operasional dan rencana rilis

| Ukuran | Target awal | Cara verifikasi |
|---|---|---|
| Integritas transaksi | Satu penjualan per pasangan kasir dan kunci idempotensi. Stok tidak negatif. | Uji checkout, pengulangan permintaan, dan stok tidak cukup pada staging dengan data sintetis. |
| Cakupan gate | Seluruh perubahan yang dipromosikan punya hasil gate dan identitas artefak yang dapat ditelusuri. | Cocokkan SHA PR, hasil job wajib, dan digest yang digunakan pada rilis. |
| Deteksi gangguan | Alert diterima SIEM atau operator dalam ≤3 menit pada skenario staging. | Ukur dari awal gangguan sampai event diterima dan catat timestamp. |
| Pemulihan backend | Layanan kembali sehat dalam ≤15 menit pada latihan rollback staging. | Ukur dari awal penanganan sampai health check dan transaksi uji berhasil. |
| Pemulihan data | Backup dapat dipulihkan dalam latihan terisolasi dengan transaksi sampel yang cocok. | Gunakan [skrip backup](../ops/backup-postgres.ps1), catat usia backup, durasi restore dan hasil rekonsiliasi. |

**Urutan kerja.** Review rancangan dan threat model untuk pengumpulan minggu 6. Sebelum demo minggu 11, prioritaskan gate High/Critical, perluasan trigger PR, SAST, SCA, secret scanning, verifikasi DAST, dan bukti operasional. Setelah demo, rangkum pengukuran dan keterbatasan untuk paper minggu 14. Minggu mengikuti kalender perkuliahan.

**Penanggung jawab berbasis peran.** Tim aplikasi menangani FR-01–FR-06 dan tes produk. Tim DevSecOps menangani pipeline, deployment, SIEM, monitoring, serta latihan pemulihan. Koordinator proyek memeriksa bukti, mengoordinasikan demo dan paper, serta mengumpulkan dokumen melalui LMS.

**Respons insiden.** Operator mencatat waktu dan layanan terdampak, meninjau dashboard serta event SIEM, dan menghubungkan gejala dengan deployment terbaru. Operator menahan promosi rilis bila perlu dan memilih recovery atau rollback yang sesuai. Setelah tindakan, operator memeriksa health check, transaksi uji, dan konsistensi data, lalu mencatat waktu pulih dan tindak lanjut. Rujuk [playbook Ansible](../ops/ansible/playbooks/).

## 7. Paket bukti dan status verifikasi

- Beri setiap bukti ID kriteria, tanggal, lingkungan, commit atau digest, hasil, dan tautan ke artefak. Tampilkan konfigurasi yang diperiksa, alur kerja dan hasilnya. Sertakan sebelum/sesudah dengan cakupan yang sebanding bila perbaikan dapat dibandingkan.
- Untuk demo, gunakan data sintetis. Tunjukkan alur kelola produk dan akun, checkout dan riwayat kasir, laporan admin, hasil job keamanan, dashboard, event SIEM, serta pemulihan. Samarkan rahasia dan data sensitif pada tangkapan layar.
- **Tes backend.** `npm test` pada baseline menghasilkan 25/25 lulus pada 1 Desember 2026. Hasil ini mencakup validasi, RBAC, dan pengujian HTTP lokal untuk riwayat/laporan. Verifikasi end-to-end di staging masih menjadi bagian dari penerimaan rilis.
- **Temuan image.** [Laporan backend 29 November 2026](../reports/trivy/kasir-backend-final-20261129.txt) mencatat 2 High dan 0 Critical. Kaitkan laporan dengan digest kandidat rilis, tindak lanjuti temuan, dan lampirkan scan ulang sebelum menyatakan gate High/Critical terpenuhi.
- **Bukti operasional.** Status deployment staging, run CI, penerimaan event Wazuh, durasi pipeline, dan hasil latihan rollback memerlukan rekaman eksekusi. Konfigurasi dan playbook lokal menjadi rujukan untuk menghasilkan bukti tersebut.
