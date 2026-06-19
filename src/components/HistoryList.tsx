/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { HistoryItem } from '../types';
import { Calendar, Trash2, Heart, AlertTriangle, ChevronRight, RefreshCw } from 'lucide-react';

interface HistoryListProps {
  history: HistoryItem[];
  onSelectHistory: (item: HistoryItem) => void;
  onDeleteHistory: (id: string) => void;
  onClearHistory: () => void;
}

export function HistoryList({ history, onSelectHistory, onDeleteHistory, onClearHistory }: HistoryListProps) {
  if (history.length === 0) {
    return (
      <div className="bg-cream rounded-2xl border border-sage/10 p-8 text-center flex flex-col items-center justify-center">
        <div className="h-12 w-12 rounded-full bg-sage/10 text-sage flex items-center justify-center mb-3">
          <Calendar className="h-6 w-6" />
        </div>
        <h4 className="text-sm font-semibold text-ink font-serif">Belum Ada Riwayat Pemindaian</h4>
        <p className="text-xs text-sage-light mt-1 max-w-[240px] font-sans">
          Unggah foto tanaman Anda di atas untuk memulai pemindaian kesehatan otomatis.
        </p>
      </div>
    );
  }

  return (
    <div className="bg-cream rounded-2xl border border-sage/10 shadow-xs p-5 font-sans">
      <div className="flex items-center justify-between border-b border-sage/5 pb-3.5 mb-4">
        <div>
          <h3 className="font-semibold text-ink text-sm font-serif">Riwayat Pemindaian ({history.length})</h3>
          <p className="text-[11px] text-sage-light mt-0.5">Tersimpan aman di peramban lokal</p>
        </div>
        <button
          onClick={onClearHistory}
          className="text-xs text-terracotta hover:text-terracotta/95 font-semibold hover:bg-terracotta/10 px-2 py-1 rounded-md transition-all flex items-center space-x-1"
        >
          <Trash2 className="h-3 w-3" />
          <span>Hapus Semua</span>
        </button>
      </div>

      <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
        {history.map((item) => {
          const formattedDate = new Date(item.timestamp).toLocaleDateString('id-ID', {
            day: 'numeric',
            month: 'short',
            hour: '2-digit',
            minute: '2-digit',
          });

          const isHealthy = item.status === 'SEHAT';

          return (
            <div
              key={item.id}
              onClick={() => onSelectHistory(item)}
              className="group flex items-center justify-between p-3 rounded-xl border border-sage/5 bg-bg-natural/30 hover:bg-sage/5 hover:border-sage/20 transition-all cursor-pointer"
            >
              <div className="flex items-center space-x-3 min-w-0">
                {/* Image preview thumbnail */}
                <div className="relative h-11 w-11 rounded-lg overflow-hidden bg-bg-natural border border-sage/5 shrink-0">
                  <img
                    src={item.imageUrls[0]}
                    alt={item.plantName}
                    className="h-full w-full object-cover group-hover:scale-105 transition-all"
                  />
                  {/* Small tag status */}
                  <span className={`absolute bottom-0 right-0 h-3 w-3 rounded-tl-md border-t border-l border-white flex items-center justify-center ${
                    isHealthy ? 'bg-sage' : 'bg-terracotta'
                  }`}>
                    {isHealthy ? (
                      <Heart className="h-1.5 w-1.5 text-white fill-current" />
                    ) : (
                      <AlertTriangle className="h-1.5 w-1.5 text-white" />
                    )}
                  </span>
                </div>

                <div className="text-left min-w-0">
                  <h4 className="text-xs font-semibold text-ink truncate leading-tight group-hover:text-sage">
                    {item.plantName || "Tanaman"}
                  </h4>
                  <p className="text-[11px] text-sage-light truncate mt-0.5" title={item.diseaseName}>
                    {item.diseaseName}
                  </p>
                  <p className="text-[10px] text-sage-light/80 font-mono mt-0.5">{formattedDate}</p>
                </div>
              </div>

              <div className="flex items-center space-x-2 shrink-0">
                <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded-md font-medium shrink-0 ${
                  isHealthy ? 'bg-sage/10 text-sage' : 'bg-terracotta/10 text-terracotta'
                }`}>
                  {item.confidence}%
                </span>
                <ChevronRight className="h-4 w-4 text-sage-light group-hover:translate-x-0.5 transition-all" />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
