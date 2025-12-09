# Qwen API

API sederhana berbasis Bun yang membungkus perintah CLI `qwen` sehingga bisa diakses melalui HTTP.

## Prasyarat
- [Bun](https://bun.sh/) terpasang.
- CLI [qwen](https://github.com/QwenLM/qwen-code) sudah tersedia di PATH (mis. `qwen -h` berjalan tanpa error).
  - Jika belum terpasang, server akan merespons 503 dengan pesan agar menginstal `qwen` terlebih dahulu.

## Konfigurasi environment
Setelan default ada di `.env`:
```
HOST=0.0.0.0
PORT=8080
SYSTEM_ROLE="Kamu adalah asisten AI umum. Jawab pertanyaan apa pun secara ringkas dan sopan. Jangan membaca atau merujuk filesystem atau direktori server."
MODEL=qwen-code-v1
```

## Pembuat
- Hasanudin H Syafaat — banghasan@gmail.com

## Menjalankan
1) Instal dependensi (jika ada):
```bash
bun install
```
2) Jalankan server (menggunakan `HOST` dan `PORT` dari `.env` atau env vars):
```bash
bun run server.ts
```
atau 

```bash
bun run start
```

Server akan menampilkan log: `API server listening on http://0.0.0.0:8080` (tergantung env).

Mode dev dengan auto-reload saat file berubah:
```bash
bun run dev
```

## Endpoint
- `GET /health`
  - Cek kesehatan server. Response: `{ "status": "ok", "qwenAvailable": true|false, "host": "...", "port": ..., "defaultModel": "...", "defaultSystemRole": "..." }`

- `POST /generate`
  - Body JSON:
    - `prompt` (string, wajib): permintaan pengguna.
    - `systemRole` (string, opsional): instruksi/role sistem; jika tidak ada memakai `SYSTEM_ROLE` dari environment.
    - `model` (string, opsional): nama model; jika tidak ada memakai `MODEL` dari environment (default `qwen-code-v1`).
  - Respon sukses: `{ "prompt": "<prompt yang dikirim>", "model": "<nama model yang dipakai>", "output": "<hasil dari qwen>", "duration": { "ms": <durasi proses dibulatkan dalam ms>, "desc": "<contoh: 1 menit 40 detik 0.123 milidetik>" } }`
  - Respon error: `{ "error": "<pesan>" , "details": "<opsional>" }`

## Contoh penggunaan dengan curl
Hanya mengirim prompt (menggunakan `SYSTEM_ROLE` dan `MODEL` dari environment):
```bash
curl -X POST http://localhost:8080/generate \
  -H "Content-Type: application/json" \
  -d '{
    "prompt": "Tuliskan fungsi JavaScript untuk menjumlahkan dua angka."
  }'
```

Mengirim atribut lengkap:
```bash
curl -X POST http://localhost:8080/generate \
  -H "Content-Type: application/json" \
  -d '{
    "prompt": "Tuliskan fungsi JavaScript untuk menjumlahkan dua angka.",
    "systemRole": "Kamu adalah asisten coding yang menulis contoh kode singkat.",
    "model": "qwen-code-v1"
  }'
```

Contoh output sukses:
```json
{
  "prompt": "Tuliskan fungsi JavaScript untuk menjumlahkan dua angka.",
  "model": "qwen-code-v1",
  "output": "function tambah(a, b) { return a + b; }\n",
  "duration": {
    "ms": 1234,
    "desc": "0 menit 1 detik 234.000 milidetik"
  }
}
```
