# QR Code Generator API dengan Logo

Backend API untuk generate QR code dengan logo menggunakan Node.js, Express, dan library terbaik untuk QR code generation.

## 🚀 Features

- ✅ Generate QR code dengan logo custom
- ✅ Support LPA activation code dengan auto-detection
- ✅ File caching untuk LPA codes
- ✅ Default logo jika tidak ada logo yang disediakan
- ✅ Customizable width & height
- ✅ Error handling yang comprehensive
- ✅ RESTful API dengan JSON response
- ✅ Static file serving untuk generated QR codes

## 📁 Struktur Project

```
new-qr-code-generator/
├── server.js                 # Entry point aplikasi
├── package.json              # Dependencies dan scripts
├── storage/                  # Folder penyimpanan QR codes
│   ├── activation_code/      # QR codes untuk LPA activation
│   ├── general/              # QR codes umum
│   └── default-logo.svg      # Default logo
└── README.md                 # Dokumentasi
```

## 🛠 Installation

1. Clone atau download project ini
2. Install dependencies:

```bash
npm install
```

3. Jalankan server:

```bash
npm start
# atau
npm run dev
```

Server akan berjalan di `http://localhost:3000`

## 📚 API Documentation

### Base URL

```
http://localhost:3000
```

### Endpoints

#### 1. Generate QR Code

```
GET /generate-qr
```

**Query Parameters:**

- `data` (required): Konten QR code
- `logo` (optional): URL gambar logo
- `width` (optional): Lebar QR code (default: 300)
- `height` (optional): Tinggi QR code (default: 300)

**Response:**

```json
{
  "status": "success",
  "message": "QR code generated successfully",
  "file_path": "/path/to/file.png",
  "url": "http://localhost:3000/storage/general/qr_1234567890.png"
}
```

#### 2. Health Check

```
GET /health
```

#### 3. API Documentation

```
GET /
```

## 🔧 Usage Examples

### 1. Generate QR Code Biasa

```bash
curl "http://localhost:3000/generate-qr?data=Hello%20World&width=400&height=400"
```

### 2. Generate QR Code dengan Logo

```bash
curl "http://localhost:3000/generate-qr?data=https://example.com&logo=https://example.com/logo.png"
```

### 3. Generate LPA Activation Code

```bash
curl "http://localhost:3000/generate-qr?data=LPA:1\$SMDP\$ABC123456"
```

### 4. Generate dengan Logo Square

```bash
curl "http://localhost:3000/generate-qr?data=Square%20Logo&logo=https://via.placeholder.com/100x100/000000/FFFFFF?text=SQ"
```

### 5. Generate dengan Logo Landscape

```bash
curl "http://localhost:3000/generate-qr?data=Landscape%20Logo&logo=https://via.placeholder.com/200x100/FF5722/FFFFFF?text=WIDE"
```

### 6. Generate dengan Logo Portrait

```bash
curl "http://localhost:3000/generate-qr?data=Portrait%20Logo&logo=https://via.placeholder.com/100x200/9C27B0/FFFFFF?text=TALL"
```

## 🧠 Logika LPA Processing

1. **Detection**: API mendeteksi string "LPA" dalam parameter `data`
2. **Extraction**: Mengekstrak activation code dari format `LPA:1$SMDP$ACTIVATION_CODE`
3. **Caching**:
   - Cek apakah file `{activation_code}.png` sudah ada di folder `activation_code`
   - Jika ada, return URL file yang sudah ada
   - Jika tidak, generate QR baru dan simpan dengan nama activation code
4. **Fallback**: Jika tidak bisa extract activation code, treat sebagai general QR

## 🎨 Logo Processing

1. **Custom Logo**: Jika parameter `logo` disediakan, API akan download dari URL
2. **Default Logo**: Jika tidak ada logo atau download gagal, gunakan default logo
3. **Flexible Aspect Ratio**:
   - **Square Logo**: Dipertahankan sebagai square
   - **Landscape Logo**: Aspect ratio dipertahankan, width maksimal 30% dari QR
   - **Portrait Logo**: Aspect ratio dipertahankan, height maksimal 30% dari QR
4. **Size Constraints**:
   - Minimum size: 20px (untuk readability)
   - Maximum size: 30% dari QR code (untuk QR code functionality)
5. **Positioning**: Logo ditempatkan di center QR code dengan pixel-perfect alignment

## 📦 Dependencies

- **express**: Web framework
- **qrcode**: Library untuk generate QR code (paling populer dan reliable)
- **jimp**: Image processing untuk menambahkan logo
- **axios**: HTTP client untuk download logo
- **cors**: CORS handling

## 🔒 Error Handling

API menangani berbagai skenario error:

- Parameter `data` tidak ada
- Gagal download logo dari URL
- Gagal generate QR code
- Gagal menyimpan file
- Invalid dimensions
- Server errors

## 🚀 Production Deployment

Untuk production, pertimbangkan:

1. **Environment Variables**:

```bash
PORT=3000
NODE_ENV=production
```

2. **Process Manager** (PM2):

```bash
npm install -g pm2
pm2 start server.js --name qr-generator
```

3. **Reverse Proxy** (Nginx):

```nginx
location /api/ {
    proxy_pass http://localhost:3000/;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
}
```

## 🧪 Testing

Test API menggunakan tools seperti:

- Postman
- curl
- Browser untuk GET requests

### Test Cases:

1. Generate QR code biasa
2. Generate QR dengan logo custom
3. Generate LPA activation code
4. Test caching LPA codes
5. Test error scenarios

## 📝 Notes

- Generated QR codes disimpan sebagai PNG files
- Default logo adalah SVG vector format
- API mendukung CORS untuk frontend integration
- File static dapat diakses langsung via `/storage/` path
- Timestamp digunakan untuk naming general QR codes

## 🤝 Contributing

Feel free to submit issues dan pull requests untuk improvements.

## 📄 License

ISC License
