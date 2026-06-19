/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface BoundingBox {
  x: number;      // percentage from left (0 to 100)
  y: number;      // percentage from top (0 to 100)
  width: number;  // width as percentage (0 to 100)
  height: number; // height as percentage (0 to 100)
  label: string;  // label describing the coordinate spot
}

export interface PlantRecommendation {
  title: string;
  content: string;
  type: 'pupuk' | 'penyiraman' | 'pemangkasan' | 'obat' | 'sinar_matahari' | 'lainnya';
}

export interface PlantAnalysisResult {
  id: string;
  status: 'SEHAT' | 'SAKIT';
  confidence: number; // e.g. 92%
  plantName: string;   // e.g. "Cabai", "Tomat", "Unknown"
  diseaseName: string; // e.g. "Bercak Daun Alternaria" or "Sehat dan Optimal"
  description: string; // detailed analysis
  detectedSymptoms: string[];
  annotations: BoundingBox[];
  recommendations: PlantRecommendation[];
  analysisTimestamp: number;
}

export interface HistoryItem {
  id: string;
  plantName: string;
  status: 'SEHAT' | 'SAKIT';
  diseaseName: string;
  confidence: number;
  imageUrls: string[]; // support multi-image
  timestamp: number;
  result: PlantAnalysisResult;
}

export interface ImageProcessOption {
  id: string;
  name: string;
  description: string;
}
