'use client';

import React, { useState, useEffect } from 'react';
import { useMarketStore } from '../store/useMarketStore';
import { SlidersHorizontal } from 'lucide-react';

interface ScreenerItem {
  symbol: string;
  market: 'stocks' | 'crypto';
  timeframe: string;
  price: number;
  changePercent: number;
  volume: number;
  volumeFormatted: string;
  benchmark: string;
  rs: number;
  dailyBias: 'Alcista' | 'Bajista' | 'Neutro';
  setup1h: 'Pullback EMA21' | 'Pullback EMA8' | 'Ruptura Nube' | 'Sin Setup';
  scoreContext: number;
  scoreSetup: number;
  scoreTotal: number;
  dataType: 'real' | 'fallback' | 'partial';
}

export interface ScreenerFilters {
  showOnlyReal: boolean;
  dailyBias: 'Alcista' | 'Bajista' | 'Neutro' | 'Todos';
  setup1h: 'Pullback EMA21' | 'Pullback EMA8' | 'Ruptura Nube' | 'Sin Setup' | 'Todos';
  minScore: number;
  minRs: number;
}

// Función evaluadora pura de condiciones. Reutilizable en el backend en Fase 7C.2 para alertas
export function matchFilters(item: ScreenerItem, filters: ScreenerFilters): boolean {
  if (filters.showOnlyReal && item.dataType !== 'real') return false;
  if (filters.dailyBias !== 'Todos' && item.dailyBias !== filters.dailyBias) return false;
  if (filters.setup1h !== 'Todos' && item.setup1h !== filters.setup1h) return false;
  if (item.scoreTotal < filters.minScore) return false;
  if (item.rs < filters.minRs) return false;
  return true;
}

export function PullbackScreener() {
  const { setActiveSymbol } = useMarketStore();
  const [marketFilter, setMarketFilter] = useState<'stocks' | 'crypto'>('crypto');
  const [items, setItems] = useState<ScreenerItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Estado de los filtros dinámicos
  const [showFilters, setShowFilters] = useState(false);
  const [filters, setFilters] = useState<ScreenerFilters>({
    showOnlyReal: false,
    dailyBias: 'Todos',
    setup1h: 'Todos',
    minScore: 0,
    minRs: -100
  });

  useEffect(() => {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

    const fetchScreenerData = async () => {
      try {
        setLoading(true);
        setError(null);
        const res = await fetch(`${apiUrl}/api/screener/dataset?market=${marketFilter}`);
        if (!res.ok) throw new Error('Failed to fetch screener data');
        const data = await res.json();
        if (data.success && data.data) {
          setItems(data.data);
        } else {
          throw new Error('Screener fetch unsuccessful');
        }
      } catch (err: any) {
        setError(err.message || 'Error fetching screeners');
      } finally {
        setLoading(false);
      }
    };

    fetchScreenerData();
  }, [marketFilter]);

  const handleRowClick = (item: ScreenerItem) => {
    setActiveSymbol(item.symbol, item.market);
  };

  // Filtrar ítems localmente para respuesta instantánea
  const filteredItems = items.filter(item => matchFilters(item, filters));

  return (
    <div className="flex flex-col h-full text-[10px] text-gray-300">
      {/* Cabecera del Screener con Toggles y Filtros */}
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center space-x-2 bg-[#090b0e] p-1 rounded-lg border border-gray-800/40 w-fit">
          <button
            onClick={() => setMarketFilter('crypto')}
            className={`px-3 py-1 rounded-md font-medium transition-all duration-200 ${
              marketFilter === 'crypto'
                ? 'bg-indigo-600/25 text-indigo-400 border border-indigo-500/30'
                : 'text-gray-400 hover:text-gray-200'
            }`}
          >
            Criptomonedas (Binance)
          </button>
          <button
            onClick={() => setMarketFilter('stocks')}
            className={`px-3 py-1 rounded-md font-medium transition-all duration-200 ${
              marketFilter === 'stocks'
                ? 'bg-indigo-600/25 text-indigo-400 border border-indigo-500/30'
                : 'text-gray-400 hover:text-gray-200'
            }`}
          >
            Acciones (Alpaca)
          </button>
        </div>

        {/* Botón para abrir/cerrar filtros */}
        <button
          onClick={() => setShowFilters(!showFilters)}
          className={`flex items-center space-x-1.5 px-2.5 py-1 rounded-md border text-[9px] font-bold transition-all duration-200 ${
            showFilters 
              ? 'bg-indigo-600/20 text-indigo-400 border-indigo-500/45' 
              : 'bg-[#0f1115]/50 text-gray-400 border-gray-800 hover:text-gray-200'
          }`}
        >
          <SlidersHorizontal size={11} />
          <span>Filtros</span>
          {filteredItems.length !== items.length && (
            <span className="ml-1 bg-indigo-500 text-white rounded-full px-1 py-0.2 text-[8px]">
              {filteredItems.length}
            </span>
          )}
        </button>
      </div>

      {/* Cajón / Drawer de Filtros Expandible */}
      {showFilters && (
        <div className="mb-2 bg-[#090b0e] border border-gray-800 p-2.5 rounded-lg grid grid-cols-2 sm:grid-cols-5 gap-2.5 shadow-lg relative z-20">
          {/* Solo Reales */}
          <div className="flex flex-col space-y-1 justify-center">
            <label className="text-gray-500 text-[8px] uppercase tracking-wider font-semibold">Datos</label>
            <label className="flex items-center space-x-1.5 cursor-pointer text-gray-300 hover:text-white mt-1">
              <input
                type="checkbox"
                checked={filters.showOnlyReal}
                onChange={(e) => setFilters({ ...filters, showOnlyReal: e.target.checked })}
                className="accent-indigo-600 rounded bg-gray-900 border-gray-800"
              />
              <span>Solo reales</span>
            </label>
          </div>

          {/* Sesgo Diario */}
          <div className="flex flex-col space-y-1">
            <label className="text-gray-500 text-[8px] uppercase tracking-wider font-semibold">Sesgo Diario</label>
            <select
              value={filters.dailyBias}
              onChange={(e) => setFilters({ ...filters, dailyBias: e.target.value as any })}
              className="bg-gray-900 border border-gray-800 rounded px-1.5 py-0.5 text-gray-300 focus:outline-none focus:border-indigo-500 text-[9px]"
            >
              <option value="Todos">Todos</option>
              <option value="Alcista">Alcista</option>
              <option value="Neutro">Neutro</option>
              <option value="Bajista">Bajista</option>
            </select>
          </div>

          {/* Setup 1H */}
          <div className="flex flex-col space-y-1">
            <label className="text-gray-500 text-[8px] uppercase tracking-wider font-semibold">Setup 1H</label>
            <select
              value={filters.setup1h}
              onChange={(e) => setFilters({ ...filters, setup1h: e.target.value as any })}
              className="bg-gray-900 border border-gray-800 rounded px-1.5 py-0.5 text-gray-300 focus:outline-none focus:border-indigo-500 text-[9px]"
            >
              <option value="Todos">Todos</option>
              <option value="Pullback EMA21">Pullback EMA21</option>
              <option value="Pullback EMA8">Pullback EMA8</option>
              <option value="Ruptura Nube">Ruptura Nube</option>
              <option value="Sin Setup">Sin Setup</option>
            </select>
          </div>

          {/* Score Mínimo */}
          <div className="flex flex-col space-y-1">
            <label className="text-gray-500 text-[8px] uppercase tracking-wider font-semibold">Score Mínimo</label>
            <input
              type="number"
              min="0"
              max="100"
              value={filters.minScore}
              onChange={(e) => setFilters({ ...filters, minScore: parseInt(e.target.value) || 0 })}
              className="bg-gray-900 border border-gray-800 rounded px-1.5 py-0.5 text-gray-300 focus:outline-none focus:border-indigo-500 text-[9px] w-full font-mono"
            />
          </div>

          {/* RS Mínimo */}
          <div className="flex flex-col space-y-1">
            <label className="text-gray-500 text-[8px] uppercase tracking-wider font-semibold">RS vs BMK Mín</label>
            <input
              type="number"
              value={filters.minRs}
              onChange={(e) => setFilters({ ...filters, minRs: parseFloat(e.target.value) || -100 })}
              className="bg-gray-900 border border-gray-800 rounded px-1.5 py-0.5 text-gray-300 focus:outline-none focus:border-indigo-500 text-[9px] w-full font-mono"
            />
          </div>
        </div>
      )}

      {loading ? (
        <div className="flex-1 flex items-center justify-center text-gray-600 text-[10px] bg-[#07080a]/30 rounded-lg border border-gray-850">
          Cargando universo de mercado...
        </div>
      ) : error ? (
        <div className="flex-1 flex items-center justify-center text-red-500/70 text-[9px] bg-[#07080a]/30 rounded-lg border border-gray-850">
          {error}
        </div>
      ) : (
        <div className="flex-1 flex flex-col overflow-hidden bg-[#07080a]/30 rounded-lg border border-gray-800/50">
          {/* Header de la tabla */}
          <div className="flex justify-between font-bold border-b border-gray-800 px-3 py-2 text-[8px] text-gray-500 uppercase tracking-wider bg-[#0f1115]/30">
            <span className="w-16">Símbolo</span>
            <span className="w-10 text-center">Datos</span>
            <span className="w-16 text-center">Sesgo Diario</span>
            <span className="w-20 text-center">Setup 1H</span>
            <span className="w-16 text-right">Último</span>
            <span className="w-14 text-right">Cambio %</span>
            <span className="w-14 text-right">Vol. 1D</span>
            <span className="w-14 text-right">RS vs BMK</span>
            <span className="w-24 text-right">Score</span>
          </div>

          {/* Filas */}
          <div className="flex-1 overflow-y-auto divide-y divide-gray-800/40 pr-1">
            {filteredItems.length === 0 ? (
              <div className="py-6 text-center text-gray-500 font-medium">
                No hay activos que cumplan con los filtros seleccionados
              </div>
            ) : (
              filteredItems.map((item) => {
                const isReal = item.dataType === 'real';
                const isPositive = item.changePercent >= 0;
                const isRsPositive = item.rs >= 0;

                // Estilos para Sesgo Diario
                const biasBg = 
                  item.dailyBias === 'Alcista' ? 'bg-green-500/10 text-green-400 border border-green-500/20' :
                  item.dailyBias === 'Bajista' ? 'bg-red-500/10 text-red-400 border border-red-500/20' :
                  'bg-gray-500/10 text-gray-400 border border-gray-550/20';

                // Estilos para Setup 1H
                const setupBg = 
                  item.setup1h === 'Pullback EMA21' ? 'bg-yellow-500/10 text-yellow-400 border border-yellow-500/20' :
                  item.setup1h === 'Pullback EMA8' ? 'bg-cyan-500/10 text-cyan-400 border border-cyan-500/20' :
                  item.setup1h === 'Ruptura Nube' ? 'bg-indigo-500/10 text-indigo-400 border border-indigo-500/20' :
                  'bg-gray-500/5 text-gray-500 border border-transparent';

                return (
                  <div
                    key={item.symbol}
                    onClick={() => handleRowClick(item)}
                    className={`flex justify-between items-center px-3 py-1.5 hover:bg-indigo-600/5 cursor-pointer transition-all duration-150 border-l-2 border-transparent hover:border-indigo-500 group ${
                      isReal ? '' : 'opacity-40 hover:opacity-75'
                    }`}
                  >
                    {/* Símbolo */}
                    <span className={`font-bold group-hover:text-indigo-400 w-16 transition-colors duration-150 ${
                      isReal ? 'text-white' : 'text-gray-500'
                    }`}>
                      {item.symbol}
                    </span>

                    {/* Datos Badge */}
                    <span className="w-10 text-center">
                      <span className={`text-[7px] px-1 py-0.2 rounded font-black ${
                        isReal 
                          ? 'bg-green-500/10 text-green-400 border border-green-500/20' 
                          : 'bg-gray-700/20 text-gray-500 border border-gray-700/40'
                      }`}>
                        {isReal ? 'REAL' : 'SIM'}
                      </span>
                    </span>

                    {/* Sesgo Diario */}
                    <span className="w-16 text-center">
                      <span className={`px-1.5 py-0.5 rounded text-[8px] font-bold ${
                        isReal ? biasBg : 'bg-gray-800/10 text-gray-500 border border-transparent'
                      }`}>
                        {item.dailyBias}
                      </span>
                    </span>

                    {/* Setup 1H */}
                    <span className="w-20 text-center">
                      <span className={`px-1.5 py-0.5 rounded text-[8px] font-bold ${
                        isReal ? setupBg : 'bg-gray-850/5 text-gray-600 border border-transparent'
                      }`}>
                        {item.setup1h}
                      </span>
                    </span>

                    {/* Último Precio */}
                    <span className={`w-16 text-right font-mono font-medium ${isReal ? '' : 'text-gray-500'}`}>
                      ${item.price.toLocaleString(undefined, {
                        minimumFractionDigits: item.price > 100 ? 2 : 4,
                        maximumFractionDigits: item.price > 100 ? 2 : 4,
                      })}
                    </span>

                    {/* Cambio % */}
                    <span
                      className={`w-14 text-right font-mono font-semibold ${
                        isReal 
                          ? (isPositive ? 'text-green-400' : 'text-red-400')
                          : 'text-gray-550'
                      }`}
                    >
                      {isPositive ? '+' : ''}
                      {item.changePercent.toFixed(2)}%
                    </span>

                    {/* Volumen */}
                    <span className="w-14 text-right font-mono text-gray-500">
                      {item.volumeFormatted}
                    </span>

                    {/* Fuerza Relativa */}
                    <span
                      className={`w-14 text-right font-mono font-semibold ${
                        isReal
                          ? (isRsPositive ? 'text-green-400' : 'text-red-400')
                          : 'text-gray-550'
                      }`}
                    >
                      {isRsPositive ? '+' : ''}
                      {item.rs.toFixed(1)}
                    </span>

                    {/* Score con barra de progreso */}
                    <div className="w-24 flex items-center justify-end space-x-1.5">
                      <span className={`font-mono font-bold w-5 text-right ${isReal ? 'text-indigo-400' : 'text-gray-500'}`}>
                        {item.scoreTotal}
                      </span>
                      <div className="w-12 bg-gray-800/80 rounded-full h-1.5 overflow-hidden">
                        <div
                          className={`h-1.5 rounded-full ${
                            isReal 
                              ? 'bg-gradient-to-r from-indigo-500 to-purple-500' 
                              : 'bg-gray-600/50'
                          }`}
                          style={{ width: `${item.scoreTotal}%` }}
                        ></div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
