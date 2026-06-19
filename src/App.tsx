/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  Leaf,
  Upload,
  AlertCircle,
  Sparkles,
  Heart,
  Activity,
  FileText,
  CheckCircle2,
  ArrowRight,
  Clock,
  Compass,
  Droplet,
  Sun,
  Sprout,
  Printer,
  ChevronRight,
  RefreshCw,
  Info,
  X,
  Plus
} from 'lucide-react';
import { PlantAnalysisResult, HistoryItem } from './types';
import { ImageProcessor, FeatureMetrics } from './components/ImageProcessor';
import { HistoryList } from './components/HistoryList';

// Agricultural dynamic tips to display on loading
const AGRI_TIPS = [
  "Bercak kuning melingkar pada cabai sering kali diakibatkan oleh jamur Alternaria atau Cercospora.",
  "Kurangnya unsur nitrogen biasanya dicitrakan dengan klorosis, yakni seluruh permukaan daun berubah menjadi hijau muda hingga kekuningan.",
  "Daun yang menggulung ke bawah secara merata dapat mengindikasikan serangan hama thrips, kutu kebul, atau kekurangan air.",
  "Karat daun adalah infeksi cendawan yang memicu bintik-bintik berwarna jingga kecoklatan mirip karat karat besi di bagian bawah daun.",
  "Penyiraman tanaman pot paling baik dilakukan pada pagi atau sore hari untuk menjamin keasaman tanah tetap terjaga seimbang."
];

export default function App() {
  // Upload and previews state
  const [files, setFiles] = useState<File[]>([]);
  const [imageUrls, setImageUrls] = useState<string[]>([]);
  const [activeImageIndex, setActiveImageIndex] = useState<number>(0);

  // Digital image processing parameters
  const [extractedMetrics, setExtractedMetrics] = useState<FeatureMetrics | null>(null);

  // API Call state
  const [loading, setLoading] = useState<boolean>(false);
  const [loadingTipIndex, setLoadingTipIndex] = useState<number>(0);
  const [error, setError] = useState<string | null>(null);
  const [analyzeResult, setAnalyzeResult] = useState<PlantAnalysisResult | null>(null);

  // Core scan history
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [selectedHistoryId, setSelectedHistoryId] = useState<string | null>(null);

  // Load history from localStorage on startup
  useEffect(() => {
    try {
      const stored = localStorage.getItem('sehat_tanaman_history');
      if (stored) {
        setHistory(JSON.parse(stored));
      }
    } catch (e) {
      console.error("Gagal memuat riwayat lokal", e);
    }
  }, []);

  // Save history helper
  const saveHistoryToLocalStorage = (newHistory: HistoryItem[]) => {
    try {
      localStorage.setItem('sehat_tanaman_history', JSON.stringify(newHistory));
      setHistory(newHistory);
    } catch (e) {
      console.error("Gagal menyimpan riwayat lokal", e);
    }
  };

  // Cycling the loading tips and quotes
  useEffect(() => {
    let interval: any;
    if (loading) {
      interval = setInterval(() => {
        setLoadingTipIndex((prev) => (prev + 1) % AGRI_TIPS.length);
      }, 5000);
    }
    return () => clearInterval(interval);
  }, [loading]);

  // Handle Drag & Drop events
  const [isDragActive, setIsDragActive] = useState<boolean>(false);

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setIsDragActive(true);
    } else if (e.type === "dragleave") {
      setIsDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      addFiles(Array.from(e.dataTransfer.files));
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.value && e.target.files) {
      addFiles(Array.from(e.target.files));
    }
  };

  const addFiles = (newFiles: File[]) => {
    const validImageFiles = newFiles.filter(file => file.type.startsWith('image/'));
    
    if (validImageFiles.length === 0) {
      setError("Silakan unggah jenis file gambar saja (.jpg, .jpeg, .png).");
      return;
    }

    setError(null);
    const updatedFiles = [...files, ...validImageFiles];
    setFiles(updatedFiles);

    const updatedUrls = [...imageUrls, ...validImageFiles.map(file => URL.createObjectURL(file))];
    setImageUrls(updatedUrls);

    // If it's the first upload, default to index 0
    if (files.length === 0) {
      setActiveImageIndex(0);
    }
  };

  const removeImage = (indexToRemove: number) => {
    const updatedFiles = files.filter((_, i) => i !== indexToRemove);
    const updatedUrls = imageUrls.filter((_, i) => i !== indexToRemove);
    
    // Revoke object URL to prevent memory leak
    URL.revokeObjectURL(imageUrls[indexToRemove]);

    setFiles(updatedFiles);
    setImageUrls(updatedUrls);

    if (activeImageIndex >= updatedFiles.length) {
      setActiveImageIndex(Math.max(0, updatedFiles.length - 1));
    }
  };

  // Helper to construct base64 representation of multiple images for API
  const convertFileToBase64 = (file: File): Promise<{ data: string; mimeType: string }> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => {
        const result = reader.result as string;
        const base64Data = result.split(',')[1];
        resolve({
          data: base64Data,
          mimeType: file.type
        });
      };
      reader.onerror = error => reject(error);
    });
  };

  // Perform Gemini analysis on uploaded picture(s)
  const handleAnalyzeStart = async () => {
    if (files.length === 0) {
      setError("Harap unggah minimal satu foto tanaman.");
      return;
    }

    setLoading(true);
    setError(null);
    setAnalyzeResult(null);

    try {
      // 1. Process all selected files to base64 payload
      const base64Images = await Promise.all(files.map(file => convertFileToBase64(file)));

      // 2. Perform server API call
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          images: base64Images
        })
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || "Gagal menghubungi server diagnosis AI.");
      }

      const result: PlantAnalysisResult = await res.json();
      setAnalyzeResult(result);

      // Add to Local Scanned History
      const newHistoryItem: HistoryItem = {
        id: "hist_" + Date.now(),
        plantName: result.plantName,
        status: result.status,
        diseaseName: result.diseaseName,
        confidence: result.confidence,
        imageUrls: [...imageUrls], // hold onto the current mock object URLs for display session
        timestamp: Date.now(),
        result: result
      };

      const updatedHistory = [newHistoryItem, ...history];
      saveHistoryToLocalStorage(updatedHistory);

    } catch (err: any) {
      console.error(err);
      setError(err?.message || "Terjadi kesalahan jaringan kala menganalisis tanaman.");
    } finally {
      setLoading(false);
    }
  };

  const handleSelectHistory = (item: HistoryItem) => {
    setAnalyzeResult(item.result);
    setImageUrls(item.imageUrls);
    // Populate dummy files representing the elements
    setFiles(item.imageUrls.map(() => new File([], "history_pic.jpg")));
    setActiveImageIndex(0);
    setError(null);
  };

  const handleDeleteHistoryItem = (id: string) => {
    const updated = history.filter(item => item.id !== id);
    saveHistoryToLocalStorage(updated);
    if (analyzeResult && history.find(h => h.id === id)?.result.id === analyzeResult.id) {
      setAnalyzeResult(null);
    }
  };

  const handleClearAllHistory = () => {
    if (confirm("Ingin menghapus seluruh riwayat pemindaian Anda secara permanen?")) {
      saveHistoryToLocalStorage([]);
      setAnalyzeResult(null);
    }
  };

  // Print Summary
  const handlePrint = () => {
    window.print();
  };

  // Helper categories icons
  const getRecommendationIcon = (type: string) => {
    switch (type) {
      case 'pupuk': return <Sprout className="h-5 w-5 text-amber-500" />;
      case 'penyiraman': return <Droplet className="h-5 w-5 text-sky-500" />;
      case 'pemangkasan': return <Info className="h-5 w-5 text-rose-500" />;
      case 'obat': return <Activity className="h-5 w-5 text-indigo-500" />;
      case 'sinar_matahari': return <Sun className="h-5 w-5 text-yellow-500" />;
      default: return <Compass className="h-5 w-5 text-emerald-500" />;
    }
  };

  return (
    <div className="min-h-screen bg-bg-natural text-ink font-sans selection:bg-sage-light/20 print:bg-white print:text-black">
      {/* Botanical Header - Natural Tones styling */}
      <header className="bg-sage text-cream shadow-sm relative overflow-hidden print:bg-none print:text-black border-b border-sage-light/20">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-sage-light/20 via-transparent to-transparent"></div>
        <div className="max-w-7xl mx-auto px-4 py-8 sm:px-6 lg:px-8 relative z-10 w-full">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center space-x-4">
              <div className="h-14 w-14 rounded-2xl bg-cream/10 backdrop-blur-md border border-cream/20 flex items-center justify-center text-cream shadow-inner shrink-0">
                <Leaf className="h-8 w-8 stroke-[1.5]" />
              </div>
              <div>
                <span className="bg-cream/15 text-cream text-[10px] font-mono font-medium uppercase px-2.5 py-0.5 rounded-full tracking-widest border border-cream/10">
                  Pengolahan Citra Digital Pertanian
                </span>
                <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight mt-1 text-cream font-serif">
                  FloraDiagnosa <span className="text-sm font-sans font-light italic opacity-60">v2.1</span>
                </h1>
                <p className="text-cream/80 text-xs sm:text-sm mt-0.5 font-sans font-light tracking-wide">
                  Sistem Identifikasi Kesehatan Daun Otomatis menggunakan Segmentasi Citra Lokal & Gemini AI
                </p>
              </div>
            </div>
            <div className="flex items-center space-x-3 text-xs bg-cream/5 border border-cream/10 p-3.5 rounded-xl max-w-sm">
              <AlertCircle className="h-5 w-5 text-terracotta shrink-0" />
              <p className="text-cream/80 text-[11px] leading-snug font-sans">
                <strong>Disclaimer:</strong> Nilai diagnosa merupakan taksiran sistem komputer mandiri. Harap hubungi konsultan botani atau laboratorium penyakit tumbuhan terkait demi langkah mitigasi lanjutan.
              </p>
            </div>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-7xl mx-auto px-4 py-8 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          
          {/* LEFT SIDE: Inputs, Uploader, Interactive Image Processor */}
          <section className="lg:col-span-7 space-y-8 flex flex-col">
            
            {/* Image Uploader Card */}
            <div className="bg-cream rounded-2xl border border-sage/10 p-6 shadow-xs relative overflow-hidden">
              <h2 className="text-md font-bold text-sage flex items-center space-x-2 mb-4 font-sans">
                <span className="h-5 w-5 rounded-md bg-sage/10 flex items-center justify-center text-sage">
                  <Upload className="h-3.5 w-3.5" />
                </span>
                <span className="tracking-wide">Unggah Foto Daun / Tanaman</span>
              </h2>

              {/* Drag & drop box */}
              <div
                id="dropzone"
                onDragEnter={handleDrag}
                onDragOver={handleDrag}
                onDragLeave={handleDrag}
                onDrop={handleDrop}
                className={`border-2 border-dashed rounded-xl p-8 text-center transition-all relative ${
                  isDragActive
                    ? 'border-sage bg-sage/5 scale-[0.99]'
                    : 'border-sage-light/20 hover:border-sage/40 hover:bg-bg-natural/40'
                }`}
              >
                <input
                  type="file"
                  id="file-upload-input"
                  multiple
                  accept="image/jpeg,image/jpg,image/png"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <label
                  htmlFor="file-upload-input"
                  className="cursor-pointer flex flex-col items-center justify-center space-y-3"
                >
                  <div className="h-12 w-12 rounded-full bg-bg-natural text-sage-light flex items-center justify-center group-hover:scale-105 transition-all">
                    <Upload className="h-6 w-6 stroke-[1.5]" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-ink">
                      Seret & taruh lembar foto di sini, atau <span className="text-terracotta hover:underline font-semibold">Pilih Berkas</span>
                    </p>
                    <p className="text-xs text-sage-light mt-1">
                      Kompatibel dengan berkas JPEG, JPG, atau PNG
                    </p>
                  </div>
                </label>
              </div>

              {/* Error Alert inside uploader */}
              {error && (
                <div id="uploader-error-message" className="mt-4 p-3 bg-terracotta/10 border border-terracotta/20 rounded-xl text-terracotta text-xs flex items-center space-x-2 font-sans">
                  <AlertCircle className="h-4 w-4 text-terracotta shrink-0" />
                  <p>{error}</p>
                </div>
              )}

              {/* Multi-Image Strip Previews */}
              {imageUrls.length > 0 && (
                <div className="mt-5 border-t border-sage/10 pt-5">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-xs font-semibold text-sage">
                      Foto Terpilih ({imageUrls.length} file - klik salah satu untuk memproses):
                    </span>
                    <button
                      onClick={() => {
                        setFiles([]);
                        setImageUrls([]);
                        setAnalyzeResult(null);
                        setError(null);
                      }}
                      className="text-[10px] font-semibold text-terracotta hover:bg-terracotta/10 px-2 py-1 rounded transition-colors"
                    >
                      Reset Semua
                    </button>
                  </div>
                  
                  <div className="flex flex-wrap gap-3">
                    {imageUrls.map((url, index) => (
                      <div
                        key={index}
                        id={`image-thumbnail-${index}`}
                        onClick={() => setActiveImageIndex(index)}
                        className={`relative h-20 w-20 rounded-xl overflow-hidden border-2 cursor-pointer transition-all ${
                          activeImageIndex === index
                            ? 'border-sage ring-2 ring-sage/20 bg-bg-natural'
                            : 'border-sage-light/20 hover:border-sage-light/40'
                        }`}
                      >
                        <img
                          src={url}
                          alt="preview"
                          className="h-full w-full object-cover"
                        />
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            removeImage(index);
                          }}
                          className="absolute -top-1 -right-1 bg-terracotta text-cream rounded-full p-1 shadow-md hover:bg-terracotta/90 transition-colors"
                          title="Hapus"
                        >
                          <X className="h-3 w-3" />
                        </button>
                        <span className="absolute bottom-0 left-0 right-0 bg-sage/80 text-[9px] text-cream text-center font-mono py-0.5">
                          Foto #{index + 1}
                        </span>
                      </div>
                    ))}
                    
                    <label
                      htmlFor="file-upload-input"
                      className="h-20 w-20 rounded-xl border-2 border-dashed border-sage-light/20 hover:border-sage flex flex-col items-center justify-center cursor-pointer hover:bg-bg-natural transition-all text-sage-light"
                    >
                      <Plus className="h-5 w-5" />
                      <span className="text-[9px] font-medium mt-1">Tambah</span>
                    </label>
                  </div>
                </div>
              )}
            </div>

            {/* Interactive Image Sandbox */}
            {imageUrls.length > 0 && (
              <ImageProcessor
                imageUrl={imageUrls[activeImageIndex]}
                onMetricsExtracted={(m) => setExtractedMetrics(m)}
              />
            )}

            {/* Action Area */}
            {imageUrls.length > 0 && (
              <div className="flex flex-col items-center">
                <button
                  id="btn-trigger-ai-analysis"
                  onClick={handleAnalyzeStart}
                  disabled={loading}
                  className={`w-full py-4 px-6 rounded-full font-semibold text-sm transition-all duration-300 flex items-center justify-center space-x-2 shadow-sm ${
                    loading
                      ? 'bg-sage-light/50 text-cream cursor-not-allowed'
                      : 'bg-sage hover:bg-sage/90 hover:scale-[1.01] text-cream active:scale-95 cursor-pointer shadow-md shadow-sage/10'
                  }`}
                >
                  {loading ? (
                    <>
                      <RefreshCw className="h-5 w-5 animate-spin text-cream" />
                      <span>Sedang Merumuskan Analisis Fitopatologi...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-5 w-5 text-cream animate-pulse" />
                      <span>Mulai Diagnosa Kesehatan AI (Natural Tones)</span>
                    </>
                  )}
                </button>
                <p className="text-[11px] text-sage-light mt-2.5 text-center leading-normal max-w-sm">
                  Mengajukan potret daun terpilih ke model AI <strong>gemini-3.5-flash</strong> untuk analisis terperinci.
                </p>
              </div>
            )}
          </section>

          {/* RIGHT SIDE: Scan Result and History */}
          <section className="lg:col-span-5 space-y-8 flex flex-col">
            
            {/* Loading & Tips screen */}
            {loading && (
              <div id="ai-loading-panel" className="bg-cream rounded-2xl border border-sage/10 p-8 shadow-xs flex flex-col items-center justify-center text-center space-y-5 animate-pulse min-h-[450px]">
                <div className="h-16 w-16 bg-bg-natural rounded-full flex items-center justify-center text-sage">
                  <Leaf className="h-8 w-8 animate-bounce text-sage" />
                </div>
                <div className="space-y-2">
                  <h3 className="font-bold text-ink text-base serif font-medium">Sedang Menghitung Matriks Segmentasi...</h3>
                  <p className="text-xs text-sage-light max-w-xs leading-relaxed">
                    Sistem sedang memilah piksel bercak daun, menganalisis tekstur kontras, dan mencocokkan pola penyakit tanaman fitopatologi.
                  </p>
                </div>
                
                {/* Farming Tips Banner */}
                <div className="bg-bg-natural/60 rounded-xl p-4 border border-sage/10 max-w-sm">
                  <div className="flex items-center justify-center space-x-1.5 text-sage font-semibold text-xs uppercase tracking-wider mb-2">
                    <Sprout className="h-4 w-4 text-sage" />
                    <span>Rekomendasi Wawasan</span>
                  </div>
                  <p className="text-xs text-ink leading-relaxed font-medium italic">
                    "{AGRI_TIPS[loadingTipIndex]}"
                  </p>
                </div>
              </div>
            )}

            {/* AI Diagnostics Outcome Board */}
            {!loading && analyzeResult && (
              <div id="ai-result-panel" className="bg-cream rounded-2xl border border-sage/10 shadow-xs overflow-hidden flex flex-col divide-y divide-sage/10 print:shadow-none print:border-none">
                
                {/* Result header */}
                <div className="p-6 bg-gradient-to-br from-bg-natural/50 to-cream flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-mono font-medium text-sage uppercase tracking-widest bg-sage/10 px-2 py-0.5 rounded-md">
                      Hasil Diagnosa Resmi #AI
                    </span>
                    <h3 className="font-bold text-2xl text-ink tracking-tight mt-1 font-serif">
                      {analyzeResult.plantName}
                    </h3>
                    <p className="text-xs text-sage-light mt-0.5 font-sans">
                      Dianalisis pada {new Date(analyzeResult.analysisTimestamp).toLocaleTimeString('id-ID')}
                    </p>
                  </div>
                  <div className="flex space-x-1.5 print:hidden">
                    <button
                      onClick={handlePrint}
                      className="p-2 rounded-xl border border-sage-light/20 text-sage hover:bg-bg-natural transition-all"
                      title="Cetak Laporan PDF"
                    >
                      <Printer className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* Score & General Status */}
                <div className="p-6">
                  <div className="flex items-center justify-between gap-4 mb-4">
                    <div>
                      <div className="text-xs text-sage-light font-medium uppercase tracking-wider">Status Kesehatan:</div>
                      <div className="text-xl font-bold mt-1.5 flex items-center space-x-2 font-serif">
                        {analyzeResult.status === 'SEHAT' ? (
                          <span className="status-badge bg-sage/10 text-sage border border-sage/20 px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider flex items-center space-x-1.5">
                            <span className="w-2.5 h-2.5 bg-sage rounded-full"></span>
                            <span>Tanaman Sehat</span>
                          </span>
                        ) : (
                          <span className="status-badge bg-terracotta/10 text-terracotta border border-terracotta/20 px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider flex items-center space-x-1.5">
                            <span className="w-2.5 h-2.5 bg-terracotta rounded-full animate-pulse"></span>
                            <span>Terdeteksi Sakit</span>
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-xs text-sage-light font-medium uppercase tracking-wider">Confidence Score:</div>
                      <span className={`inline-block text-2xl font-semibold mt-1 font-mono ${
                        analyzeResult.status === 'SEHAT' ? 'text-sage' : 'text-terracotta'
                      }`}>
                        {analyzeResult.confidence}%
                      </span>
                    </div>
                  </div>

                  {/* Meter slider */}
                  <div className="w-full h-2.5 bg-bg-natural rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-750 ${
                        analyzeResult.status === 'SEHAT' ? 'bg-sage' : 'bg-terracotta'
                      }`}
                      style={{ width: `${analyzeResult.confidence}%` }}
                    ></div>
                  </div>
                </div>

                {/* Interactive Leaf Annotation Coordinates Panel */}
                <div className="p-6">
                  <h4 className="text-xs font-semibold text-sage uppercase tracking-wider mb-3">
                    📍 Anotasi Gejala Deteksi Daun
                  </h4>
                  
                  {/* Absolute positioning mapping box */}
                  <div className="relative rounded-xl overflow-hidden shadow-inner border border-sage/10 bg-bg-natural aspect-video flex items-center justify-center group overflow-y-hidden">
                    <img
                      src={imageUrls[0] || ""}
                      alt={analyzeResult.plantName}
                      className="absolute inset-0 h-full w-full object-cover opacity-90"
                    />
                    
                    {/* Render bounding boxes coordinates */}
                    {analyzeResult.annotations.map((box, index) => {
                      return (
                        <div
                          key={index}
                          id={`annotation-overlay-${index}`}
                          className="absolute border-2 border-terracotta bg-terracotta/10 rounded-sm hover:bg-terracotta/30 transition-all cursor-pointer flex flex-col justify-between p-1 select-none"
                          style={{
                            left: `${box.x}%`,
                            top: `${box.y}%`,
                            width: `${box.width}%`,
                            height: `${box.height}%`,
                          }}
                          title={box.label}
                        >
                          <span className="bg-terracotta text-[8px] font-bold text-cream px-1.5 rounded-sm shadow-md shrink-0 w-fit leading-tight py-0.5 truncate max-w-full">
                            #{index + 1} {box.label}
                          </span>
                        </div>
                      );
                    })}

                    {analyzeResult.annotations.length === 0 && (
                      <div className="absolute inset-0 flex items-center justify-center bg-sage/40 text-cream text-xs font-medium backdrop-blur-xs">
                        Tidak ada tanda anomali parah yang ditemukan.
                      </div>
                    )}
                  </div>
                  <p className="text-[10px] text-sage-light mt-2 italic leading-relaxed">
                    *Anotasi warna terracotta di atas menggambarkan area yang dianalisis oleh sistem pengolahan citra digital sebagai lokasi anomali.
                  </p>
                </div>

                {/* Diagnosis explanation & Symptoms */}
                <div className="p-6 space-y-4">
                  <div>
                    <h4 className="text-xs font-semibold text-sage-light uppercase tracking-wider mb-1">
                      📁 Jenis Kejanggalan / Masalah
                    </h4>
                    <div className="text-lg font-bold text-ink leading-tight font-serif">
                      {analyzeResult.diseaseName}
                    </div>
                  </div>

                  <div>
                    <h4 className="text-xs font-semibold text-sage-light uppercase tracking-wider mb-2">
                      📝 Keterangan & Narasi Ilmiah
                    </h4>
                    <p className="text-xs text-ink/80 leading-relaxed bg-bg-natural/50 p-3.5 rounded-xl border border-sage/10 font-sans">
                      {analyzeResult.description}
                    </p>
                  </div>

                  {analyzeResult.detectedSymptoms.length > 0 && (
                    <div>
                      <h4 className="text-xs font-semibold text-sage-light uppercase tracking-wider mb-2">
                        🔍 Ciri Khas Daun / Gejala Terlihat
                      </h4>
                      <div className="flex flex-wrap gap-1.5">
                        {analyzeResult.detectedSymptoms.map((sym, index) => (
                          <span
                            key={index}
                            className="bg-terracotta/10 text-terracotta border border-terracotta/20 text-[10px] font-semibold px-2.5 py-1 rounded-lg"
                          >
                            • {sym}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Practical Botanical Recommendations */}
                <div className="p-6 bg-bg-natural/10">
                  <h4 className="text-xs font-semibold text-sage uppercase tracking-wider mb-3">
                    🌱 Tips & Rekomendasi Perawatan
                  </h4>
                  
                  <div className="space-y-4">
                    {analyzeResult.recommendations.map((rec, idx) => {
                      return (
                        <div
                          key={idx}
                          id={`recommendation-card-${idx}`}
                          className="flex gap-3 bg-cream p-4 rounded-xl border border-sage/5 shadow-xxs transition-all hover:border-sage/20"
                        >
                          <div className="h-9 w-9 rounded-xl bg-bg-natural flex items-center justify-center shrink-0 text-sage">
                            {getRecommendationIcon(rec.type)}
                          </div>
                          <div>
                            <h5 className="font-bold text-xs text-sage capitalize leading-relaxed">
                              {rec.title}
                            </h5>
                            <p className="text-[11px] text-sage-light mt-0.5 leading-relaxed font-sans">
                              {rec.content}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Extra Botanical Fact */}
                <div className="p-4 bg-sage text-cream text-center text-xs font-medium font-serif italic">
                  🌿 Mari pelihara kesuburan bumi dan kebun kita secara lestari
                </div>
              </div>
            )}

            {/* Empty State placeholder */}
            {!loading && !analyzeResult && (
              <div id="empty-state-welcome-panel" className="bg-cream rounded-2xl border border-sage/10 p-8 text-center flex flex-col items-center justify-center space-y-4 min-h-[450px]">
                <div className="h-16 w-16 bg-bg-natural rounded-2xl flex items-center justify-center text-sage rotate-6">
                  <Leaf className="h-8 w-8" />
                </div>
                <div className="space-y-2 max-w-sm">
                  <h3 className="font-semibold text-ink text-xl font-serif">Selamat Datang di FloraDiagnosa</h3>
                  <p className="text-xs text-sage-light leading-relaxed font-sans">
                    Sistem terintegrasi untuk mengevaluasi status kesehatan daun berbasis pengolah citra digital komputer lokal dan AI.
                  </p>
                </div>
                
                <div className="w-full text-left bg-bg-natural/50 rounded-xl p-4 border border-sage/10 text-xs text-ink space-y-2.5">
                  <span className="font-bold text-[10px] text-sage-light uppercase tracking-wider block">
                    🦠 Gejala Penyakit Tanaman Terindentifikasi:
                  </span>
                  <div className="grid grid-cols-2 gap-2 text-[11px] text-sage">
                    <div className="flex items-center space-x-1">
                      <span className="text-terracotta">●</span> <span>Bercak Daun Nektosis</span>
                    </div>
                    <div className="flex items-center space-x-1">
                      <span className="text-terracotta">●</span> <span>Embun Tepung Cendawan</span>
                    </div>
                    <div className="flex items-center space-x-1">
                      <span className="text-terracotta">●</span> <span>Klorosis Klorofil</span>
                    </div>
                    <div className="flex items-center space-x-1">
                      <span className="text-terracotta">●</span> <span>Layu Bakteri / Kering</span>
                    </div>
                    <div className="flex items-center space-x-1">
                      <span className="text-terracotta">●</span> <span>Mosaik Belang Daun</span>
                    </div>
                    <div className="flex items-center space-x-1">
                      <span className="text-sage">●</span> <span>Kondisi Sehat</span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Past Analysed History logs */}
            <HistoryList
              history={history}
              onSelectHistory={handleSelectHistory}
              onDeleteHistory={handleDeleteHistoryItem}
              onClearHistory={handleClearAllHistory}
            />
          </section>

        </div>
      </main>

      {/* Modern footer */}
      <footer className="bg-sage text-cream/70 py-10 mt-16 border-t border-sage-light/20 font-sans print:hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-3">
          <p className="text-xs">
            © 2026 Sistem Identifikasi Kesehatan Tanaman. Dibuat berbasis riset Pengolahan Citra Digital Pertanian.
          </p>
          <div className="flex items-center justify-center space-x-5 text-[11px] opacity-85">
            <span>Model: Gemini 3.5 Flash</span>
            <span>•</span>
            <span>Teknologi: HTML5 Canvas, React, Express CJS</span>
            <span>•</span>
            <span>Bahasa: Indonesia, English</span>
          </div>
          <p className="text-[10px] text-cream/50 max-w-md mx-auto leading-normal">
            Peringatan: Diagnosis visual digital adalah alat bantu prediksi awal, tidak menggantikan saran fisik laboratorium pertanian lokal untuk skala kebun industri.
          </p>
        </div>
      </footer>
    </div>
  );
}
