'use client';

import React, { useEffect } from 'react';
import { useMarketStore } from '../store/useMarketStore';

export function WatchlistSidebar() {
  const { watchlist, activeSymbol, setActiveSymbol, updateWatchlistPrices } = useMarketStore();

  useEffect(() => {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

    const fetchPrices = async () => {
      try {
        const res = await fetch(`${apiUrl}/api/watchlist/prices`);
        if (!res.ok) throw new Error('Failed to fetch pricing');
        const data = await res.json();
        if (data.success && data.data) {
          updateWatchlistPrices(data.data);
        }
      } catch (err) {
        console.error('Error fetching watchlist prices:', err);
      }
    };

    fetchPrices(); // Inicial
    const interval = setInterval(fetchPrices, 10000); // Polling cada 10s

    return () => clearInterval(interval);
  }, [updateWatchlistPrices]);

  return (
    <div className="w-64 bg-gray-900 border-l border-gray-800 flex flex-col h-full text-xs">
      <div className="p-3 border-b border-gray-800 flex justify-between items-center bg-gray-950">
        <span className="font-bold text-gray-300 uppercase tracking-wider text-xs">Watchlist</span>
        <button className="text-gray-400 hover:text-white px-2 py-0.5 border border-gray-700 rounded bg-gray-800">
          + Add
        </button>
      </div>

      <div className="flex justify-between px-3 py-2 text-gray-500 font-semibold border-b border-gray-800 bg-gray-900">
        <span className="w-20">Símbolo</span>
        <span className="w-16 text-right">Precio</span>
        <span className="w-12 text-right">Var %</span>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-gray-800/40">
        {watchlist.map((item) => {
          const isActive = item.symbol === activeSymbol;
          const isPositive = item.change.startsWith('+');

          return (
            <div
              key={item.symbol}
              onClick={() => setActiveSymbol(item.symbol, item.market)}
              className={`flex justify-between items-center px-3 py-2.5 cursor-pointer transition-colors duration-150 ${
                isActive ? 'bg-indigo-600/20 border-l-2 border-indigo-500 text-white' : 'hover:bg-gray-800/50 text-gray-300'
              }`}
            >
              <div className="flex flex-col w-20">
                <span className="font-bold">{item.symbol}</span>
                <span className="text-[10px] text-gray-500 uppercase">{item.market}</span>
              </div>

              <span className="w-16 text-right font-mono text-[11px]">{item.price}</span>

              <span
                className={`w-12 text-right font-mono font-semibold ${
                  isPositive ? 'text-green-500' : 'text-red-500'
                }`}
              >
                {item.change}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
