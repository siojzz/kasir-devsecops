# Bukti rubrik 3.2

## Pemindaian statis playbook Ansible

Buka **GitHub Actions → Infrastructure - Checkov → IaC static analysis → Scan Ansible playbooks with Checkov**. Job memindai direktori `ops/ansible/playbooks` dengan `--framework ansible`. Laporan menyimpan nama kebijakan, nama task, lokasi YAML, dan hasil. Artefak `checkov-iac-reports` memuat `ansible.json` dan `dockerfile.json`. Pemindaian Dockerfile ditampilkan pada langkahnya sendiri.

Satu contoh bukti ialah `CKV2_ANSIBLE_KASIR_1` pada task `Inspect Kasir containers` di `hardening-audit.yml`. Kebijakan proyek memeriksa argumen `argv` pada task Ansible `command` yang dianalisis Checkov. Pemeriksaan menolak `--privileged` dan `--privileged=true`. Kebijakan bawaan `CKV2_ANSIBLE_3` memeriksa penanganan error pada blok rollback dan uji kandidat. Workflow juga mengecek bahwa Checkov benar-benar mengevaluasi `hardening-audit.yml` dan laporan tidak mencatat kesalahan parsing.

## Hardening runtime dan kontrol CIS yang dicocokkan

Jalankan dari root repo di Ubuntu WSL saat stack Kasir berjalan.

```bash
ansible-playbook -i ops/ansible/inventory/inventory.ini ops/ansible/playbooks/hardening-audit.yml
```

| Kontrol runtime terpilih | Bukti yang diperiksa pada backend |
|---|---|
| Membatasi kapabilitas Linux | `HostConfig.CapDrop` mencakup `ALL`. |
| Menghindari container privileged | `HostConfig.Privileged` bernilai `false`. |
| Memasang filesystem utama hanya baca | `HostConfig.ReadonlyRootfs` bernilai `true`. |
| Mencegah penambahan privilege proses | `HostConfig.SecurityOpt` mencakup `no-new-privileges:true`. |

Konfigurasi ada di bagian backend pada [docker-compose.yml](../docker-compose.yml). Bukti penerapan diperoleh dari `docker inspect` dan assertion di [playbook audit](../ops/ansible/playbooks/hardening-audit.yml). Pemetaan ini mencakup kontrol runtime yang tercantum di tabel. Kontrol host Docker/WSL, daemon, dan layanan lain memerlukan pemeriksaan tersendiri. [Acuan CIS Docker Benchmark](https://www.cisecurity.org/benchmark/docker)

## Penjelasan demo

“Saya tunjukkan log Checkov untuk playbook Ansible. Di hasilnya terlihat nama kebijakan, task, dan lokasi YAML. Kemudian saya jalankan audit Ansible untuk memastikan pengaturan hardening diterapkan pada container yang sedang berjalan.”
