'use client';

import React, { useState, useEffect } from 'react';

interface SectorPerf {
  sector: string;
  weekly: number;
  daily: number;
  bullishRatio: number;
}

export function SectorsHeatmap({ view }: { view: 'weekly' | 'daily' }) {
  const [sectorsData, setSectorsData] = useState<SectorPerf[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

    const fetchSectors = async () => {
      try {
        setLoading(true);
        const res = await fetch(`${apiUrl}/api/sectors`);
        if (!res.ok) throw new Error('Failed to fetch sectors performance');
        const data = await res.json();
        if (data.success && data.data) {
          setSectorsData(data.data);
        } else {
          throw new Error('Sectors fetch unsuccessful');
        }
      } catch (err: any) {
        setError(err.message || 'Error fetching sectors');
      } finally {
        setLoading(false);
      }
    };

    fetchSectors();
  }, []);

  if (loading) return <div className="h-full flex items-center justify-center text-gray-600 text-[10px]">Cargando sectores...</div>;
  if (error) return <div className="h-full flex items-center justify-center text-red-500/70 text-[9px]">{error}</div>;
  const sorted = [...sectorsData].sort((a, b) => view === 'weekly' ? b.weekly - a.weekly : b.daily - a.daily);

  return (
    <div className="flex flex-col h-full overflow-y-auto text-[10px] text-gray-300">
      <div className="flex justify-between font-bold border-b border-gray-800 pb-1.5 mb-1.5 text-[9px] text-gray-500 uppercase tracking-wider">
        <span className="w-28">Categoría</span>
        <span className="w-16 text-right">Rendimiento</span>
        <span className="w-16 text-right">Bullish Ratio</span>
      </div>

      <div className="flex-1 space-y-1 pr-1">
        {sorted.map((s) => {
          const perf = view === 'weekly' ? s.weekly : s.daily;
          const isPositive = perf >= 0;
          const heatBg = isPositive
            ? `rgba(38, 166, 154, ${Math.min(0.08 + Math.abs(perf) * 0.08, 0.3)})`
            : `rgba(239, 83, 80, ${Math.min(0.08 + Math.abs(perf) * 0.08, 0.3)})`;

          return (
            <div
              key={s.sector}
              style={{ backgroundColor: heatBg }}
              className="flex justify-between items-center px-2 py-1.5 rounded border border-gray-800/40"
            >
              <span className="font-semibold text-white truncate w-28">{s.sector}</span>
              <span className={`w-16 text-right font-mono font-bold ${isPositive ? 'text-green-400' : 'text-red-400'}`}>
                {isPositive ? '+' : ''}{perf.toFixed(2)}%
              </span>
              <div className="w-16 flex items-center justify-end space-x-1.5">
                <span className="font-mono text-[9px] text-gray-400">{(s.bullishRatio * 100).toFixed(0)}%</span>
                <div className="w-8 bg-gray-800 h-1.5 rounded overflow-hidden border border-gray-700/55">
                  <div
                    className="bg-green-400 h-full"
                    style={{ width: `${s.bullishRatio * 100}%` }}
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
