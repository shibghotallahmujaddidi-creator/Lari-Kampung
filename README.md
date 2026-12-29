# Lari Kampung

**Main di sini: https://shibghotallahmujaddidi-creator.github.io/Lari-Kampung/**

Game lari 3D di browser yang dikendalikan **gerakan badan lewat webcam**. Geser badan untuk pindah jalur, angkat tangan untuk melompat. Bisa 1 atau 2 pemain dengan satu kamera.

## Cara main

| | Pemain 1 | Pemain 2 |
|---|---|---|
| Kamera | Berdiri di kiri layar | Berdiri di kanan layar |
| Keyboard | A, D, W | Panah kiri, kanan, atas |
| Remote TV (1 pemain) | Tombol arah | - |

- **Santai** (3-4 tahun): 90 detik, tidak bisa kalah
- **Seru** (5-7 tahun) dan **Jagoan**: 3 nyawa untuk 1 pemain
- **2 pemain**: 90 detik, tidak ada yang kalah

Jarak dari kamera: sekitar 2 meter untuk 1 anak, 2,5-3 meter untuk 2 anak. Kosongkan lantai di sekitarnya.

## Memasang di GitHub Pages

1. Unggah **isi** folder ini. `index.html` harus berada di halaman depan repo.
2. Buka **Settings > Pages**. Di *Source* pilih **Deploy from a branch**, branch **main**, folder **/(root)**, lalu **Save**.
3. Tunggu beberapa menit. Alamatnya https://shibghotallahmujaddidi-creator.github.io/Lari-Kampung/.

Kamera hanya bisa menyala lewat alamat `https://` atau `localhost`.

## Mencoba di komputer sendiri

Jangan klik dua kali `index.html`. Jalankan server kecil di folder ini:

```
python -m http.server 8000
```

Lalu buka `http://localhost:8000`.

## Isi folder

| Folder | Isi |
|---|---|
| `js/` | Kode game: alur (`game.js`), dunia 3D (`world.js`), kamera dan gerakan (`control.js`, `pose-worker.js`), suara (`sound.js`) |
| `data/` | Model tokoh dan pengenal gerakan |
| `tex/` | Tekstur dan langit |
| `lib/` | three.js dan MediaPipe |

Yang mudah diubah di `js/game.js`: `LEVEL` (kecepatan, waktu, nyawa) dan `NAME` (nama yang tampil di layar). Tulisan gapura ada di `js/world.js`.

## Privasi

Gambar kamera hanya diproses di perangkat pemain. Tidak ada yang direkam atau dikirim.

## Kredit

| Bahan | Lisensi |
|---|---|
| [three.js](https://threejs.org) | MIT (lihat `lisensi/`) |
| [MediaPipe Tasks Vision dan Pose Landmarker Lite](https://github.com/google-ai-edge/mediapipe), Google | Apache 2.0 |
| [MakeHuman](https://github.com/makehumancommunity/makehuman): badan, baju, sepatu | CC0 |
| [Poly Haven](https://polyhaven.com): langit dan tekstur | CC0 |
| [EZ-Tree](https://github.com/dgreenheck/ez-tree): daun dan rumput | MIT |
| [Mixamo](https://www.mixamo.com): gerakan lari dan diam | Ketentuan Adobe: boleh di dalam game, jangan disebar sebagai file animasi terpisah |

Kampung, rumah, kendaraan, kostum pahlawan, dan musiknya dibuat khusus untuk game ini.
