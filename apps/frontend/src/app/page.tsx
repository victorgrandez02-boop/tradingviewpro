'use client';

import React, { useRef, useState, useEffect } from 'react';
import { useMarketStore } from '../store/useMarketStore';
import { useMarketData } from '../hooks/useMarketData';
import { WatchlistSidebar } from '../components/WatchlistSidebar';
import { MarketChart } from '../components/MarketChart';
import { RsiChart } from '../components/RsiChart';
import { MacdChart } from '../components/MacdChart';
import { SectorsHeatmap } from '../components/SectorsHeatmap';
import { PullbackScreener } from '../components/PullbackScreener';
import { useDrawingStore } from '../store/useDrawingStore';
import { 
  MousePointer, 
  Slash, 
  ArrowRight, 
  Type, 
  ArrowUpCircle, 
  ArrowDownCircle, 
  Grid3X3,
  Columns,
  Anchor,
  BarChart3,
  Undo2, 
  Redo2, 
  Trash2,
  Bell
} from 'lucide-react';
import { AlertsSidebar } from '../components/AlertsSidebar';

export default function Dashboard() {
  const { activeSymbol, activeMarket, loadWorkspace, panels } = useMarketStore();
  const [activeTab, setActiveTab] = useState<'daily' | 'weekly'>('daily');

  // Rehidratar Workspace de la base de datos al montar la aplicación
  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);
  const [showAlertsSidebar, setShowAlertsSidebar] = useState(false);
  const [unreadAlertsCount, setUnreadAlertsCount] = useState(0);

  // Zustand drawings state
  const {
    activeTool,
    selectedDrawingId,
    lastModifiedPaneKey,
    setActiveTool,
    undo,
    redo,
    deleteDrawing
  } = useDrawingStore();

  // Carga de datos reales históricos para el Símbolo Activo en los 3 timeframes
  const data1D = useMarketData(activeSymbol, activeMarket, (panels.P3 || '1d') as any);
  const data1H = useMarketData(activeSymbol, activeMarket, (panels.P4 || '1h') as any);
  const data15M = useMarketData(activeSymbol, activeMarket, (panels.P5 || '15m') as any);

  // Referencias para sincronización temporal (1H, RSI y MACD)
  const chartsToSyncRef = useRef<any[]>([]);

  // Limpiar referencias al cambiar de símbolo
  useEffect(() => {
    chartsToSyncRef.current = [];
  }, [activeSymbol]);

  const handle1HCreated = (chart: any) => {
    chartsToSyncRef.current[0] = chart;
    checkAndSync();
  };

  const handleRsiCreated = (chart: any) => {
    chartsToSyncRef.current[1] = chart;
    checkAndSync();
  };

  const handleMacdCreated = (chart: any) => {
    chartsToSyncRef.current[2] = chart;
    checkAndSync();
  };

  const checkAndSync = () => {
    const validCharts = chartsToSyncRef.current.filter(Boolean);
    if (validCharts.length === 3) {
      let isSyncing = false;
      validCharts.forEach((chart, idx) => {
        chart.timeScale().subscribeVisibleLogicalRangeChange((range: any) => {
          if (isSyncing || !range) return;
          isSyncing = true;
          validCharts.forEach((otherChart, oIdx) => {
            if (idx !== oIdx) {
              otherChart.timeScale().setVisibleLogicalRange(range);
            }
          });
          isSyncing = false;
        });
      });
    }
  };

  // Safe undo/redo triggering based on last modified pane
  const handleUndo = async () => {
    const [sym, tf] = lastModifiedPaneKey ? lastModifiedPaneKey.split(':') : [activeSymbol, '1h'];
    await undo(sym, tf, activeMarket);
  };

  const handleRedo = async () => {
    const [sym, tf] = lastModifiedPaneKey ? lastModifiedPaneKey.split(':') : [activeSymbol, '1h'];
    await redo(sym, tf, activeMarket);
  };

  const handleDelete = () => {
    if (selectedDrawingId) {
      const pane = lastModifiedPaneKey || `${activeSymbol}:1h`;
      const [sym, tf] = pane.split(':');
      deleteDrawing(sym, tf, selectedDrawingId);
    }
  };

  return (
    <div className="flex h-screen w-full flex-col bg-[#0b0d10] text-[#e1e1e1] text-xs font-sans overflow-hidden">
      {/* HEADER PRINCIPAL */}
      <header className="flex h-12 border-b border-gray-800/80 items-center justify-between px-4 bg-[#0f1115]">
        <div className="flex items-center space-x-6">
          <div className="flex items-center space-x-2">
            <div className="w-2.5 h-2.5 rounded-full bg-indigo-500 animate-pulse" />
            <span className="font-extrabold text-sm tracking-wider text-white">TRADING TERMINAL</span>
            <span className="text-[10px] text-gray-500 px-1 py-0.5 border border-gray-800 rounded bg-[#0b0d10]">V1</span>
          </div>

          <div className="h-4 w-[1px] bg-gray-800" />

          {/* Información del Símbolo Activo */}
          <div className="flex items-center space-x-3">
            <span className="text-sm font-bold text-white tracking-wide">{activeSymbol}</span>
            <span className="text-[10px] uppercase font-semibold text-gray-500 px-1.5 py-0.5 rounded bg-gray-800/40">
              {activeMarket}
            </span>
          </div>
        </div>

        {/* Controles de Alertas y Conexión */}
        <div className="flex items-center space-x-3">
          {/* Botón de Campana de Alertas */}
          <button
            onClick={() => setShowAlertsSidebar(!showAlertsSidebar)}
            className={`relative p-2 rounded-full border transition-all duration-200 ${
              showAlertsSidebar
                ? 'bg-indigo-600/20 text-indigo-400 border-indigo-500/40'
                : 'bg-gray-900 border-gray-800 text-gray-400 hover:text-gray-200'
            }`}
            title="Alertas de mercado"
          >
            <Bell size={13} />
            {unreadAlertsCount > 0 && (
              <span className="absolute -top-1 -right-1 bg-red-500 text-white text-[8px] font-black rounded-full w-4 h-4 flex items-center justify-center animate-pulse">
                {unreadAlertsCount}
              </span>
            )}
          </button>

          {/* Indicador de Estado de Conexión */}
          <div className="flex items-center space-x-2 text-[10px] text-gray-400 font-semibold bg-gray-900/60 px-2.5 py-1 rounded-full border border-gray-800">
            <div className={`w-1.5 h-1.5 rounded-full ${data1H.connectionStatus === 'streaming' ? 'bg-green-500 animate-pulse' : data1H.connectionStatus === 'polling' ? 'bg-blue-400 animate-pulse' : 'bg-red-500'}`} />
            <span>
              {data1H.connectionStatus === 'streaming' ? 'WS Activo (Binance)' : data1H.connectionStatus === 'polling' ? 'REST Polling Activo' : 'Desconectado'}
            </span>
          </div>
        </div>
      </header>

      {/* BODY DE LA APLICACIÓN */}
      <div className="flex flex-1 overflow-hidden">
        {/* BARRA DE HERRAMIENTAS DE DIBUJO LATERAL */}
        <div className="w-12 border-r border-gray-800/60 bg-[#0c0e12] flex flex-col items-center py-4 space-y-3 z-20">
          {/* Cursor Select */}
          <button
            onClick={() => setActiveTool(null)}
            className={`p-2 rounded-lg transition-all duration-200 group relative ${activeTool === null ? 'bg-indigo-600/25 text-indigo-400 border border-indigo-500/30' : 'text-gray-500 hover:text-gray-200 hover:bg-gray-800/40'}`}
            title="Seleccionar / Mover"
          >
            <MousePointer size={16} />
            <span className="absolute left-14 scale-0 group-hover:scale-100 bg-gray-900 border border-gray-800 text-[10px] text-gray-300 px-2 py-1 rounded shadow-md whitespace-nowrap z-50 transition-all duration-150">
              Cursor (Seleccionar/Mover)
            </span>
          </button>

          <div className="h-[1px] w-6 bg-gray-800/50" />

          {/* Trendline */}
          <button
            onClick={() => setActiveTool('trendline')}
            className={`p-2 rounded-lg transition-all duration-200 group relative ${activeTool === 'trendline' ? 'bg-indigo-600/25 text-indigo-400 border border-indigo-500/30' : 'text-gray-500 hover:text-gray-200 hover:bg-gray-800/40'}`}
            title="Línea de Tendencia"
          >
            <Slash size={16} className="-rotate-45" />
            <span className="absolute left-14 scale-0 group-hover:scale-100 bg-gray-900 border border-gray-800 text-[10px] text-gray-300 px-2 py-1 rounded shadow-md whitespace-nowrap z-50 transition-all duration-150">
              Línea de Tendencia
            </span>
          </button>

          {/* Horizontal Ray */}
          <button
            onClick={() => setActiveTool('horizontal_ray')}
            className={`p-2 rounded-lg transition-all duration-200 group relative ${activeTool === 'horizontal_ray' ? 'bg-indigo-600/25 text-indigo-400 border border-indigo-500/30' : 'text-gray-500 hover:text-gray-200 hover:bg-gray-800/40'}`}
            title="Rayo Horizontal"
          >
            <ArrowRight size={16} />
            <span className="absolute left-14 scale-0 group-hover:scale-100 bg-gray-900 border border-gray-800 text-[10px] text-gray-300 px-2 py-1 rounded shadow-md whitespace-nowrap z-50 transition-all duration-150">
              Rayo Horizontal
            </span>
          </button>

          {/* Text */}
          <button
            onClick={() => setActiveTool('text')}
            className={`p-2 rounded-lg transition-all duration-200 group relative ${activeTool === 'text' ? 'bg-indigo-600/25 text-indigo-400 border border-indigo-500/30' : 'text-gray-500 hover:text-gray-200 hover:bg-gray-800/40'}`}
            title="Texto"
          >
            <Type size={16} />
            <span className="absolute left-14 scale-0 group-hover:scale-100 bg-gray-900 border border-gray-800 text-[10px] text-gray-300 px-2 py-1 rounded shadow-md whitespace-nowrap z-50 transition-all duration-150">
              Texto
            </span>
          </button>

          {/* Long Position */}
          <button
            onClick={() => setActiveTool('long_position')}
            className={`p-2 rounded-lg transition-all duration-200 group relative ${activeTool === 'long_position' ? 'bg-indigo-600/25 text-indigo-400 border border-indigo-500/30' : 'text-gray-500 hover:text-gray-200 hover:bg-gray-800/40'}`}
            title="Posición Larga"
          >
            <ArrowUpCircle size={16} />
            <span className="absolute left-14 scale-0 group-hover:scale-100 bg-gray-900 border border-gray-800 text-[10px] text-gray-300 px-2 py-1 rounded shadow-md whitespace-nowrap z-50 transition-all duration-150">
              Posición Larga (Stop/Target)
            </span>
          </button>

          {/* Short Position */}
          <button
            onClick={() => setActiveTool('short_position')}
            className={`p-2 rounded-lg transition-all duration-200 group relative ${activeTool === 'short_position' ? 'bg-indigo-600/25 text-indigo-400 border border-indigo-500/30' : 'text-gray-500 hover:text-gray-200 hover:bg-gray-800/40'}`}
            title="Posición Corta"
          >
            <ArrowDownCircle size={16} />
            <span className="absolute left-14 scale-0 group-hover:scale-100 bg-gray-900 border border-gray-800 text-[10px] text-gray-300 px-2 py-1 rounded shadow-md whitespace-nowrap z-50 transition-all duration-150">
              Posición Corta (Stop/Target)
            </span>
          </button>

          {/* Fibonacci Retracement */}
          <button
            onClick={() => setActiveTool('fibonacci')}
            className={`p-2 rounded-lg transition-all duration-200 group relative ${activeTool === 'fibonacci' ? 'bg-indigo-600/25 text-indigo-400 border border-indigo-500/30' : 'text-gray-500 hover:text-gray-200 hover:bg-gray-800/40'}`}
            title="Retroceso de Fibonacci"
          >
            <Grid3X3 size={16} />
            <span className="absolute left-14 scale-0 group-hover:scale-100 bg-gray-900 border border-gray-800 text-[10px] text-gray-300 px-2 py-1 rounded shadow-md whitespace-nowrap z-50 transition-all duration-150">
              Retroceso de Fibonacci
            </span>
          </button>

          {/* Parallel Channel */}
          <button
            onClick={() => setActiveTool('parallel_channel')}
            className={`p-2 rounded-lg transition-all duration-200 group relative ${activeTool === 'parallel_channel' ? 'bg-indigo-600/25 text-indigo-400 border border-indigo-500/30' : 'text-gray-500 hover:text-gray-200 hover:bg-gray-800/40'}`}
            title="Canal Paralelo"
          >
            <Columns size={16} />
            <span className="absolute left-14 scale-0 group-hover:scale-100 bg-gray-900 border border-gray-800 text-[10px] text-gray-300 px-2 py-1 rounded shadow-md whitespace-nowrap z-50 transition-all duration-150">
              Canal Paralelo
            </span>
          </button>

          {/* Anchored VWAP */}
          <button
            onClick={() => setActiveTool('anchored_vwap')}
            className={`p-2 rounded-lg transition-all duration-200 group relative ${activeTool === 'anchored_vwap' ? 'bg-indigo-600/25 text-indigo-400 border border-indigo-500/30' : 'text-gray-500 hover:text-gray-200 hover:bg-gray-800/40'}`}
            title="VWAP Anclado"
          >
            <Anchor size={16} />
            <span className="absolute left-14 scale-0 group-hover:scale-100 bg-gray-900 border border-gray-800 text-[10px] text-gray-300 px-2 py-1 rounded shadow-md whitespace-nowrap z-50 transition-all duration-150">
              VWAP Anclado
            </span>
          </button>

          {/* Anchored Volume Profile */}
          <button
            onClick={() => setActiveTool('anchored_volume_profile')}
            className={`p-2 rounded-lg transition-all duration-200 group relative ${activeTool === 'anchored_volume_profile' ? 'bg-indigo-600/25 text-indigo-400 border border-indigo-500/30' : 'text-gray-500 hover:text-gray-200 hover:bg-gray-800/40'}`}
            title="Perfil de Volumen Anclado"
          >
            <BarChart3 size={16} />
            <span className="absolute left-14 scale-0 group-hover:scale-100 bg-gray-900 border border-gray-800 text-[10px] text-gray-300 px-2 py-1 rounded shadow-md whitespace-nowrap z-50 transition-all duration-150">
              Perfil de Volumen Anclado
            </span>
          </button>

          <div className="h-[1px] w-6 bg-gray-800/50" />

          {/* Undo */}
          <button
            onClick={handleUndo}
            className="p-2 rounded-lg text-gray-500 hover:text-gray-200 hover:bg-gray-800/40 transition-all duration-200 group relative"
            title="Deshacer (Ctrl+Z)"
          >
            <Undo2 size={16} />
            <span className="absolute left-14 scale-0 group-hover:scale-100 bg-gray-900 border border-gray-800 text-[10px] text-gray-300 px-2 py-1 rounded shadow-md whitespace-nowrap z-50 transition-all duration-150">
              Deshacer
            </span>
          </button>

          {/* Redo */}
          <button
            onClick={handleRedo}
            className="p-2 rounded-lg text-gray-500 hover:text-gray-200 hover:bg-gray-800/40 transition-all duration-200 group relative"
            title="Rehacer (Ctrl+Y)"
          >
            <Redo2 size={16} />
            <span className="absolute left-14 scale-0 group-hover:scale-100 bg-gray-900 border border-gray-800 text-[10px] text-gray-300 px-2 py-1 rounded shadow-md whitespace-nowrap z-50 transition-all duration-150">
              Rehacer
            </span>
          </button>

          {/* Delete Selection */}
          <button
            onClick={handleDelete}
            disabled={!selectedDrawingId}
            className={`p-2 rounded-lg transition-all duration-200 group relative ${selectedDrawingId ? 'text-red-400 hover:bg-red-950/20 hover:text-red-300' : 'text-gray-700 cursor-not-allowed'}`}
            title="Eliminar Dibujo Seleccionado (Delete)"
          >
            <Trash2 size={16} />
            <span className="absolute left-14 scale-0 group-hover:scale-100 bg-gray-900 border border-gray-800 text-[10px] text-gray-300 px-2 py-1 rounded shadow-md whitespace-nowrap z-50 transition-all duration-150">
              Eliminar (Supr)
            </span>
          </button>
        </div>

        {/* PANEL DE GRÁFICOS (IZQUIERDA + CENTRO) */}
        <div className="flex-1 flex flex-col overflow-hidden">
          
          {/* Fila Superior: Gráfico 1H (Principal) y Paneles RSI / MACD a la izquierda */}
          <div className="flex-[3] flex border-b border-gray-800/80 overflow-hidden">
            {/* Paneles de Indicadores Sincronizados (P1 y P2) */}
            <div className="w-64 flex flex-col border-r border-gray-800 bg-[#0f1115]/50 overflow-hidden">
              <div className="flex-1 border-b border-gray-800 flex flex-col p-2.5 overflow-hidden">
                <span className="font-bold text-[9px] text-gray-500 uppercase tracking-wider mb-1">P1: MACD 1H</span>
                <div className="flex-1 overflow-hidden">
                  {data1H.loading ? (
                    <div className="h-full flex items-center justify-center text-gray-600">Cargando...</div>
                  ) : (
                    <MacdChart candles={data1H.candles} onChartCreated={handleMacdCreated} />
                  )}
                </div>
              </div>
              <div className="flex-1 flex flex-col p-2.5 overflow-hidden">
                <span className="font-bold text-[9px] text-gray-500 uppercase tracking-wider mb-1">P2: RSI 1H</span>
                <div className="flex-1 overflow-hidden">
                  {data1H.loading ? (
                    <div className="h-full flex items-center justify-center text-gray-600">Cargando...</div>
                  ) : (
                    <RsiChart candles={data1H.candles} onChartCreated={handleRsiCreated} />
                  )}
                </div>
              </div>
            </div>
            
            {/* Gráficos de Velas Principales (P4 y P5) */}
            <div className="flex-1 flex overflow-hidden bg-[#07080a]">
              {/* Gráfico 1H Principal con Overlays */}
              <div className="flex-[2] border-r border-gray-800 flex flex-col p-2.5 overflow-hidden">
                <span className="font-bold text-[9px] text-gray-500 uppercase tracking-wider mb-1">
                  P4: Gráfico Principal 1H (Ichimoku + EMAs/SMAs + VWAP)
                </span>
                <div className="flex-1 overflow-hidden">
                  {data1H.loading ? (
                    <div className="h-full flex items-center justify-center text-gray-600">Descargando mercado...</div>
                  ) : data1H.error ? (
                    <div className="h-full flex items-center justify-center text-red-500/70">{data1H.error}</div>
                  ) : (
                    <MarketChart 
                      key={`P4:${activeSymbol}:${panels.P4 || "1h"}`} 
                      candles={data1H.candles} 
                      timeframe={panels.P4 || "1h"} 
                      onChartCreated={handle1HCreated} 
                    />
                  )}
                </div>
              </div>

              {/* Gráfico 15m Secundario */}
              <div className="flex-1 flex flex-col p-2.5 overflow-hidden">
                <span className="font-bold text-[9px] text-gray-500 uppercase tracking-wider mb-1">P5: Gráfico 15m</span>
                <div className="flex-1 overflow-hidden">
                  {data15M.loading ? (
                    <div className="h-full flex items-center justify-center text-gray-600">Descargando mercado...</div>
                  ) : data15M.error ? (
                    <div className="h-full flex items-center justify-center text-red-500/70">{data15M.error}</div>
                  ) : (
                    <MarketChart 
                      key={`P5:${activeSymbol}:${panels.P5 || "15m"}`}
                      candles={data15M.candles} 
                      timeframe={panels.P5 || "15m"} 
                      indicatorsConfig={{ showSma200: false, showEma21: true, showVwap: true, showIchimoku: false, show1DAnchored: false }} 
                    />
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Fila Intermedia: Gráfico Diario P3 */}
          <div className="flex-[1.5] border-b border-gray-800/80 flex flex-col p-2.5 bg-[#07080a] overflow-hidden">
            <span className="font-bold text-[9px] text-gray-500 uppercase tracking-wider mb-1">P3: Gráfico Diario (1D)</span>
            <div className="flex-1 overflow-hidden">
              {data1D.loading ? (
                <div className="h-full flex items-center justify-center text-gray-600">Descargando mercado...</div>
              ) : data1D.error ? (
                <div className="h-full flex items-center justify-center text-red-500/70">{data1D.error}</div>
              ) : (
                <MarketChart 
                  key={`P3:${activeSymbol}:${panels.P3 || "1d"}`}
                  candles={data1D.candles} 
                  timeframe={panels.P3 || "1d"} 
                  indicatorsConfig={{ showSma200: true, showEma21: true, showVwap: false, showIchimoku: false, show1DAnchored: false }} 
                />
              )}
            </div>
          </div>

          {/* Fila Inferior: Screeners e Heatmaps (P6, P7 y P8) */}
          <div className="flex-[1.5] flex bg-[#0f1115]/50 overflow-hidden divide-x divide-gray-800">
            {/* P6: Categorías Cripto Semanales */}
            <div className="flex-1 flex flex-col p-2.5 overflow-hidden">
              <span className="font-bold text-[9px] text-gray-500 uppercase tracking-wider mb-1.5">P6: Categorías Cripto (Semanal)</span>
              <div className="flex-1 overflow-hidden">
                <SectorsHeatmap view="weekly" />
              </div>
            </div>

            {/* P7: Categorías Cripto Diarias */}
            <div className="flex-1 flex flex-col p-2.5 overflow-hidden">
              <span className="font-bold text-[9px] text-gray-500 uppercase tracking-wider mb-1.5">P7: Categorías Cripto (Diario)</span>
              <div className="flex-1 overflow-hidden">
                <SectorsHeatmap view="daily" />
              </div>
            </div>

            {/* P8: Candidatos Pullback */}
            <div className="flex-1 flex flex-col p-2.5 overflow-hidden">
              <span className="font-bold text-[9px] text-gray-500 uppercase tracking-wider mb-1.5">P8: Candidatos Pullback</span>
              <div className="flex-1 overflow-hidden">
                <PullbackScreener />
              </div>
            </div>
          </div>

        </div>

        {/* COLUMNA DERECHA: WATCHLIST */}
        <WatchlistSidebar />
      </div>

      {showAlertsSidebar && (
        <AlertsSidebar
          onClose={() => setShowAlertsSidebar(false)}
          onUnreadCountChange={setUnreadAlertsCount}
        />
      )}
    </div>
  );
}
