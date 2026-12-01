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

## Urutan presentasi

| Waktu | Tampilkan | Yang disampaikan |
|---|---|---|
| 0:00–1:00 | [Arsitektur dan STRIDE](PRD.md) | Alur browser → NGINX → API → PostgreSQL, jaringan DB internal, ancaman perubahan stok dan akses riwayat lintas kasir. |
| 1:00–3:00 | Aplikasi | Login sebagai Admin dan tampilkan katalog atau akun Kasir. Login sebagai Kasir di sesi browser terpisah, pilih produk uji, bayar, lalu tampilkan struk dan riwayat. |
| 3:00–4:30 | [Workflow](../.github/workflows/container-security.yml) dan output rehearsal | Tunjukkan hasil tes, RBAC/CSRF, checkout dan pengulangan request yang menghasilkan satu penjualan. Jelaskan gate PR dan gate vendor saat rilis. Gunakan run GitHub jika sudah tersedia. |
| 4:30–5:30 | [Bukti Trivy](../reports/trivy/remediasi-image-lokal-20261201.json) | Tunjukkan enam komponen dengan 0 temuan pada scan yang tercatat. Sebutkan temuan vendor tersisa dan bahwa rilis penuh masih ditahan. |
| 5:30–7:00 | Grafana, Prometheus, Alertmanager, Wazuh | Tunjukkan probe aktif dan hasil jalur alert dari laporan. Gunakan event sebelumnya untuk menjelaskan eskalasi dan pemulihan. |
| 7:00–8:00 | [Matriks rubrik](../reports/remediasi-devsecops-20261201.md) | Tunjukkan bukti restore staging dan status tiap kriteria. Sebutkan bukti yang masih perlu dikumpulkan, termasuk LMS dan latihan rollback penuh. |

## Jawaban singkat saat ditanya

- **Kenapa Trivy 0 tidak sama dengan seluruh stack bebas risiko?** Temuan berlaku untuk paket pada enam komponen dan database Trivy saat scan. Image vendor dinilai pada gate rilis tersendiri dan hasilnya tercatat.
- **Apa yang mencegah transaksi ganda?** Backend menerima kunci idempotensi per kasir. Pada rehearsal, permintaan yang diulang mengembalikan struk yang sama dan stok hanya berkurang sekali.
- **Kenapa Suricata punya pengecualian Checkov?** Entrypoint perlu inisialisasi packet capture. Proses sensor kemudian memakai akun `suricata`. Health check memverifikasi UID proses utama dan hasil scan mencatat pengecualian itu.
- **Bagaimana cara membuktikan recovery?** Skrip staging memulihkan dump ke database lain dan memverifikasi satu record audit. Laporan membedakan bukti restore dengan latihan rollback aplikasi yang masih diperlukan.
