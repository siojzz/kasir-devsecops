# Bukti rubrik 3.2

## Pemindaian statis playbook Ansible

Buka **GitHub Actions → Infrastructure - Checkov → Rubrik 3.2 - Ansible static analysis → Scan Ansible playbooks with Checkov**. Tunjukkan target `ops/ansible/playbooks` dan opsi `--framework ansible` di log. Job ini menjalankan Checkov langsung dengan Python. Ringkasan run menampilkan jumlah pemeriksaan lulus, gagal, dan kesalahan parsing. Unduh artefak `checkov-ansible-report` untuk melihat `ansible.json` yang mencantumkan kebijakan, lokasi YAML, task, dan hasil. Job **Dockerfile static analysis** memiliki laporan sendiri.

Satu contoh bukti ialah `CKV2_ANSIBLE_KASIR_1` pada task `Inspect Kasir containers` di `hardening-audit.yml`. Kebijakan proyek memeriksa argumen `argv` pada task Ansible `command` yang dianalisis Checkov. Pemeriksaan menolak `--privileged` dan `--privileged=true`. Kebijakan bawaan `CKV2_ANSIBLE_3` memeriksa penanganan error pada blok rollback dan uji kandidat. Workflow juga mengecek bahwa Checkov benar-benar mengevaluasi `hardening-audit.yml` dan laporan tidak mencatat kesalahan parsing.

## Bukti runtime untuk kontrol CIS Docker Benchmark v1.9.0

Jalankan dari root repo di Ubuntu WSL saat stack Kasir berjalan.

```bash
ansible-playbook -i ops/ansible/inventory/inventory.ini ops/ansible/playbooks/hardening-audit.yml
```

| Kontrol | Bukti yang diuji pada frontend, backend, dan PostgreSQL |
|---|---|
| 5.4 Membatasi kapabilitas Linux | `CapDrop` memuat `ALL`. Frontend dan backend memiliki `CapAdd=[]`. PostgreSQL hanya memiliki lima kapabilitas yang ditetapkan playbook untuk inisialisasi, lalu audit memeriksa proses utama dengan `CapEff=0`. |
| 5.5 Menghindari container privileged | `HostConfig.Privileged=false`. |
| 5.13 Memasang filesystem utama hanya baca | `HostConfig.ReadonlyRootfs=true`. |
| 5.26 Mencegah penambahan privilege proses | `HostConfig.SecurityOpt` memuat `no-new-privileges:true`. |

Tunjukkan baris `CIS ... PASS` yang memuat nomor kontrol, nama container, dan nilai efektif, lalu `PLAY RECAP`. Verifikasi lokal 13 Desember 2026 menghasilkan 12 hasil kontrol lulus, dengan `ok=17 changed=0 failed=0` pada playbook. Bukti berasal dari `docker inspect` dan assertion di [playbook audit](../ops/ansible/playbooks/hardening-audit.yml). Cakupan audit adalah empat kontrol runtime pada tiga container Kasir. Host Windows/WSL, konfigurasi daemon, layanan monitoring, dan Wazuh berada di luar cakupan hasil ini. [CIS Docker Benchmark](https://www.cisecurity.org/benchmark/docker)

## Penjelasan demo

“Saya tunjukkan log Checkov untuk playbook Ansible. Di hasilnya terlihat nama kebijakan, task, dan lokasi YAML. Kemudian saya jalankan audit Ansible untuk memastikan pengaturan hardening diterapkan pada container yang sedang berjalan.”
