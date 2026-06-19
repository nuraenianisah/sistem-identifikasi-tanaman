/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";

// Load environment variables
dotenv.config();

// Initialize the Google GenAI SDK client
// Per instructions, user-agent is set to 'aistudio-build'
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    }
  }
});

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Increase payload limit to support large high-res image uploads
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ extended: true, limit: "50mb" }));

  // API router
  app.get("/api/health", (req, res) => {
    res.json({ status: "healthy", timestamp: Date.now() });
  });

  app.post("/api/analyze", async (req, res) => {
    try {
      const { images } = req.body; // Array of { data: string (base64 without header), mimeType: string }

      if (!images || !Array.isArray(images) || images.length === 0) {
        return res.status(400).json({ error: "Silakan unggah minimal satu foto tanaman/daun." });
      }

      // Check if API key is set
      if (!process.env.GEMINI_API_KEY) {
        return res.status(500).json({
          error: "Sistem belum siap: Kunci API Gemini (GEMINI_API_KEY) tidak ditemukan di Secrets. Silakan tambahkan kunci API terlebih dahulu di Settings > Secrets."
        });
      }

      // Prepare parts for Gemini API
      // The Gemini API accepts parts of type { inlineData: { data: string, mimeType: string } } and { text: string }
      const contentParts: any[] = [];

      // Add each image
      images.forEach((img, idx) => {
        contentParts.push({
          inlineData: {
            mimeType: img.mimeType || "image/jpeg",
            data: img.data, // raw base64 string
          },
        });
      });

      // Add detailed analysis guidelines in the text prompt
      contentParts.push({
        text: `Anda adalah pakar fitopatologi (pakar penyakit tanaman) dan pengolah citra digital pertanian.
Tugas Anda adalah mengidentifikasi dan mendiagnosis kondisi tanaman berdasarkan foto daun atau tanaman yang dikirimkan.

Instruksi Detail:
1. Analisis citra secara visual untuk mendeteksi tanda penyakit, hama, defisiensi nutrisi, layu, atau sebaliknya kondisi sehat walafiat.
2. Tentukan nama tanaman jika terdeteksi (contoh: "Cabai", "Tomat", "Mangga", "Padi", "Pohon Pisang"). Jika bukan tanaman/daun, sebutkan secara sopan di bagian ringkasan dan berikan diagnosis umum.
3. Tentukan status tanaman: harus berupa salah satu "SEHAT" atau "SAKIT".
4. Kembangkan confidence score (skor keyakinan) dari 1 hingga 100 berdasarkan tingkat kejelasan gejala di gambar.
5. Identifikasi nama penyakit atau kejanggalan spesifik (misalnya: "Bercak Daun Alternaria (Leaf Spot)", "Mosaik Virus (Tobacco Mosaic Virus)", "Ulat Grayak", "Embun Tepung (Powderly Mildew)", "Klorosis Kekurangan Zat Besi"). Jika SEHAT, berikan label "Sehat & Optimal".
6. Ciri-ciri visual yang ditemukan harus dicantumkan di list "detectedSymptoms" (dalam bahasa Indonesia).
7. Tentukan koordinat letak gejala atau area mencurigakan pada gambar di parameter "annotations". Koordinat ini menggunakan persentase (0 hingga 100) dari lebar dan tinggi gambar.
   X adalah jarak dari kiri (0-100), Y adalah jarak dari atas (0-100). Width dan Height adalah skala kotak dari 1-100. Berikan label ringkas (seperti "Bercak Daun", "Klorosis Daun", "Serangan Kutu", "Ujung Daun Kering", "Area Daun Sehat"). Berikan antara 1 sampai 5 koordinat representatif.
   *Penting: Annotations harus disesuaikan perkiraan letak visual pada daun.*
8. Berikan deskripsi mendalam dalam bahasa Indonesia tentang kejanggalan atau kondisi sehat tersebut di parameter "description".
9. Berikan 3-5 tips rekomendasi perawatan tanaman yang spesifik dan praktis di parameter "recommendations":
   - Untuk tanaman SAKIT: resepkan pemangkasan khsus, obat fungisida organik, frekuensi siram, nutrisi khusus atau perlindungan hama.
   - Untuk tanaman SEHAT: resepkan jadwal pemupukan NPK, sanitasi, kebutuhan matahari, dan trik agar tanaman tumbuh semakin subur.`
      });

      // Define standard JSON schema for Gemini response to ensure reliability
      const responseSchema = {
        type: Type.OBJECT,
        properties: {
          status: {
            type: Type.STRING,
            description: "Status kesehatan tanaman, harus bernilai 'SEHAT' atau 'SAKIT'",
          },
          confidence: {
            type: Type.NUMBER,
            description: "Persentase keyakinan hasil diagnosis (1-100)",
          },
          plantName: {
            type: Type.STRING,
            description: "Nama spesies tanaman yang diidentifikasi dari gambar, contoh: 'Tanaman Cabai', 'Mangga', 'Unknown'",
          },
          diseaseName: {
            type: Type.STRING,
            description: "Nama penyakit tanaman atau gejala kekurangan nutrisi, e.g. 'Bercak Daun Alternaria' atau 'Busuk Buah Antraknosa'. Jika sehat tuliskan 'Sehat & Optimal'",
          },
          description: {
            type: Type.STRING,
            description: "Penjelasan diagnosis ilmiah namun ramah pemula mengenai ciri visual daun, penyebab, dan ringkasan keadaan tanaman dalam bahasa Indonesia.",
          },
          detectedSymptoms: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: "Daftar ciri visual/gejala yang terdeteksi, contoh: ['Bercak coklat berbentuk melingkar', 'Pinggiran daun menguning', 'Daun melingkar ke bawah']",
          },
          annotations: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                x: { type: Type.NUMBER, description: "Koordinat X pusat/kiri bercak dalam persentase lebar gambar (0-100)" },
                y: { type: Type.NUMBER, description: "Koordinat Y pusat/atas bercak dalam persentase tinggi gambar (0-100)" },
                width: { type: Type.NUMBER, description: "Lebar kotak highlight dalam persentase lebar gambar (1-100)" },
                height: { type: Type.NUMBER, description: "Tinggi kotak highlight dalam persentase tinggi gambar (1-100)" },
                label: { type: Type.STRING, description: "Keterangan titik contoh: 'Bercak Nekrotik', 'Tingkat Keparahan', 'Bagian Layu', 'Bagian Sehat'" }
              },
              required: ["x", "y", "width", "height", "label"],
            },
            description: "Anotasi koordinat visual gejala pada daun untuk di-render di atas foto (1-5 kotak)",
          },
          recommendations: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING, description: "Judul rekomendasi singkat, e.g., 'Isolasi Tanaman', 'Gunakan Fungisida Nabati'" },
                content: { type: Type.STRING, description: "Langkah-langkah detil cara melakukannya, dosis, bahan yang dibutuhkan, atau frekuensi." },
                type: { type: Type.STRING, description: "Kategori tipe: 'pupuk', 'penyiraman', 'pemangkasan', 'obat', 'sinar_matahari', atay 'lainnya'" }
              },
              required: ["title", "content", "type"],
            },
            description: "Daftar panduan perawatan tanaman yang mendetail",
          }
        },
        required: ["status", "confidence", "plantName", "diseaseName", "description", "detectedSymptoms", "annotations", "recommendations"]
      };

      // Call the Gemini model
      // We are using 'gemini-2.5-flash' for multimodal text & image analysis
      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: { parts: contentParts },
        config: {
          responseMimeType: "application/json",
          responseSchema: responseSchema,
          temperature: 0.2, // low temperature for more rigid diagnostic data
        }
      });

      const rawText = response.text;
      if (!rawText) {
        throw new Error("Gemini tidak mengembalikan hasil analisis teks.");
      }

      // Parse JSON from the response text
      const parsedData = JSON.parse(rawText.trim());

      // Return analysis result
      const result = {
        id: "res_" + Math.random().toString(36).substring(2, 9),
        status: parsedData.status === "SEHAT" ? "SEHAT" : "SAKIT",
        confidence: Number(parsedData.confidence) || 80,
        plantName: parsedData.plantName || "Tanaman",
        diseaseName: parsedData.diseaseName || (parsedData.status === "SEHAT" ? "Sehat" : "Penyakit Tidak Diketahui"),
        description: parsedData.description || "Analisis daun rampung.",
        detectedSymptoms: Array.isArray(parsedData.detectedSymptoms) ? parsedData.detectedSymptoms : [],
        annotations: Array.isArray(parsedData.annotations) ? parsedData.annotations : [],
        recommendations: Array.isArray(parsedData.recommendations) ? parsedData.recommendations : [],
        analysisTimestamp: Date.now(),
      };

      res.json(result);

    } catch (error: any) {
      console.error("Analysis API Error:", error);
      res.status(500).json({
        error: "Gagal memproses gambar melalui sistem AI. Pastikan format gambar valid dan silakan coba beberapa saat lagi.",
        details: error?.message || String(error)
      });
    }
  });

  // Serve client assets
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on port ${PORT}`);
  });
}

startServer();
