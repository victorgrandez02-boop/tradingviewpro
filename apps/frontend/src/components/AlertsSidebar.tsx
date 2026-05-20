'use client';

import React, { useState, useEffect } from 'react';
import { useMarketStore } from '../store/useMarketStore';
import { X, Trash2, Plus, CheckCheck, Clock, AlertTriangle, Bell, Play } from 'lucide-react';

interface AlertRule {
  id: number;
  symbol: string | null;
  market: 'stocks' | 'crypto';
  timeframe: string;
  dailyBias: string | null;
  setup1h: string | null;
  minScore: number;
  minRs: number;
  isActive: boolean;
  cooldownMin: number;
  state: string;
  lastTriggered: string | null;
}

interface AlertEvent {
  id: number;
  alertId: number;
  symbol: string;
  price: number;
  message: string;
  isRead: boolean;
  triggeredAt: string;
}

interface AlertsSidebarProps {
  onClose: () => void;
  onUnreadCountChange: (count: number) => void;
}

export function AlertsSidebar({ onClose, onUnreadCountChange }: AlertsSidebarProps) {
  const { setActiveSymbol } = useMarketStore();
  const [activeTab, setActiveTab] = useState<'events' | 'rules'>('events');
  const [events, setEvents] = useState<AlertEvent[]>([]);
  const [rules, setRules] = useState<AlertRule[]>([]);
  const [showCreateForm, setShowCreateForm] = useState(false);

  // Formulario de creación
  const [symbol, setSymbol] = useState('');
  const [market, setMarket] = useState<'crypto' | 'stocks'>('crypto');
  const [dailyBias, setDailyBias] = useState('Todos');
  const [setup1h, setSetup1h] = useState('Todos');
  const [minScore, setMinScore] = useState(0);
  const [minRs, setMinRs] = useState(-100);
  const [cooldownMin, setCooldownMin] = useState(60);

  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

  // Cargar datos
  const fetchAlertData = async () => {
    try {
      // 1. Cargar reglas
      const rulesRes = await fetch(`${apiUrl}/api/alerts`);
      const rulesJson = await rulesRes.json();
      if (rulesJson.success) setRules(rulesJson.data);

      // 2. Cargar eventos
      const eventsRes = await fetch(`${apiUrl}/api/alerts/events`);
      const eventsJson = await eventsRes.json();
      if (eventsJson.success) {
        setEvents(eventsJson.data);
        const unreadCount = eventsJson.data.filter((e: AlertEvent) => !e.isRead).length;
        onUnreadCountChange(unreadCount);
      }
    } catch (err) {
      console.error('Failed to fetch alerts data', err);
    }
  };

  useEffect(() => {
    fetchAlertData();
    // Loop de refresco de la UI cada 10 segundos
    const id = setInterval(fetchAlertData, 10000);
    return () => clearInterval(id);
  }, [market]);

  // Crear Alerta
  const handleCreateAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch(`${apiUrl}/api/alerts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          symbol: symbol.trim() || undefined,
          market,
          dailyBias: dailyBias === 'Todos' ? undefined : dailyBias,
          setup1h: setup1h === 'Todos' ? undefined : setup1h,
          minScore,
          minRs,
          cooldownMin
        })
      });
      const data = await res.json();
      if (data.success) {
        setShowCreateForm(false);
        // Reset form
        setSymbol('');
        setDailyBias('Todos');
        setSetup1h('Todos');
        setMinScore(0);
        setMinRs(-100);
        setCooldownMin(60);
        // Recargar
        fetchAlertData();
      }
    } catch (err) {
      console.error('Failed to create alert rule', err);
    }
  };

  // Eliminar Alerta
  const handleDeleteRule = async (id: number) => {
    try {
      const res = await fetch(`${apiUrl}/api/alerts/${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (data.success) {
        fetchAlertData();
      }
    } catch (err) {
      console.error('Failed to delete alert rule', err);
    }
  };

  // Marcar eventos como leídos
  const handleMarkAllRead = async () => {
    try {
      const res = await fetch(`${apiUrl}/api/alerts/events/read`, { method: 'PUT' });
      const data = await res.json();
      if (data.success) {
        fetchAlertData();
      }
    } catch (err) {
      console.error('Failed to mark alerts read', err);
    }
  };

  const handleEventClick = (event: AlertEvent) => {
    // Buscar mercado de la regla vinculada
    const rule = rules.find(r => r.id === event.alertId);
    const mkt = rule ? rule.market : 'crypto';
    setActiveSymbol(event.symbol, mkt);
  };

  return (
    <div className="fixed right-0 top-0 w-80 h-screen bg-[#0c0e12]/95 border-l border-gray-800 shadow-2xl flex flex-col z-50 backdrop-blur-md">
      {/* Sidebar Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-800 bg-[#0f1115]/80">
        <div className="flex items-center space-x-2">
          <Bell className="text-indigo-400" size={15} />
          <span className="font-extrabold text-white text-xs tracking-wider">ALERTAS DE MERCADO</span>
        </div>
        <button onClick={onClose} className="text-gray-500 hover:text-gray-200 transition-colors">
          <X size={16} />
        </button>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-gray-800 bg-[#0a0c0f]">
        <button
          onClick={() => setActiveTab('events')}
          className={`flex-1 py-2 text-center text-[10px] font-bold transition-all duration-200 ${
            activeTab === 'events' 
              ? 'text-indigo-400 border-b-2 border-indigo-500 bg-indigo-500/5' 
              : 'text-gray-500 hover:text-gray-300'
          }`}
        >
          Eventos Recientes
        </button>
        <button
          onClick={() => setActiveTab('rules')}
          className={`flex-1 py-2 text-center text-[10px] font-bold transition-all duration-200 ${
            activeTab === 'rules' 
              ? 'text-indigo-400 border-b-2 border-indigo-500 bg-indigo-500/5' 
              : 'text-gray-500 hover:text-gray-300'
          }`}
        >
          Configurar Reglas
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-3">
        {activeTab === 'events' ? (
          <div className="space-y-2.5">
            {events.length > 0 && (
              <div className="flex justify-end">
                <button
                  onClick={handleMarkAllRead}
                  className="flex items-center space-x-1 px-2 py-0.8 rounded bg-gray-900 border border-gray-800 text-gray-400 hover:text-gray-200 text-[8px] font-bold transition-all"
                >
                  <CheckCheck size={11} />
                  <span>Marcar todo como leído</span>
                </button>
              </div>
            )}

            {events.length === 0 ? (
              <div className="text-center py-10 text-gray-600 font-medium">
                No hay disparos de alertas registrados
              </div>
            ) : (
              events.map((event) => (
                <div
                  key={event.id}
                  onClick={() => handleEventClick(event)}
                  className={`p-2.5 rounded-lg border cursor-pointer hover:bg-indigo-600/5 transition-all relative group ${
                    event.isRead 
                      ? 'bg-gray-950/20 border-gray-900 text-gray-500' 
                      : 'bg-[#0f1115]/50 border-indigo-500/20 text-gray-200 shadow-md shadow-indigo-900/5'
                  }`}
                >
                  {/* Punto indicador de no leído */}
                  {!event.isRead && (
                    <div className="absolute top-2.5 right-2.5 w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
                  )}

                  <div className="flex items-center justify-between font-bold mb-1">
                    <span className={event.isRead ? 'text-gray-500' : 'text-white'}>{event.symbol}</span>
                    <span className="font-mono text-[9px]">${event.price.toLocaleString()}</span>
                  </div>

                  <p className="text-[9px] leading-relaxed mb-1.5 pr-2">{event.message}</p>
                  
                  <div className="flex items-center justify-between text-[8px] text-gray-500">
                    <span className="flex items-center space-x-1">
                      <Clock size={10} />
                      <span>{new Date(event.triggeredAt).toLocaleTimeString()}</span>
                    </span>
                    <span className="opacity-0 group-hover:opacity-100 flex items-center space-x-0.8 text-indigo-400 font-bold transition-opacity">
                      <Play size={8} />
                      <span>Ver Chart</span>
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        ) : (
          <div className="space-y-3.5">
            {/* Botón de agregar */}
            {!showCreateForm && (
              <button
                onClick={() => setShowCreateForm(true)}
                className="w-full flex items-center justify-center space-x-1.5 py-1.5 rounded-lg bg-indigo-600 text-white text-[10px] font-bold hover:bg-indigo-500 transition-all shadow-lg shadow-indigo-900/10"
              >
                <Plus size={14} />
                <span>Nueva Regla de Alerta</span>
              </button>
            )}

            {/* Formulario de creación */}
            {showCreateForm && (
              <form onSubmit={handleCreateAlert} className="bg-gray-950/40 border border-gray-800 p-3 rounded-lg space-y-2.5">
                <div className="flex items-center justify-between border-b border-gray-850 pb-1.5 mb-1">
                  <span className="font-bold text-white text-[9px] uppercase tracking-wider">Nueva Condición</span>
                  <button type="button" onClick={() => setShowCreateForm(false)} className="text-gray-500 hover:text-gray-300">
                    <X size={12} />
                  </button>
                </div>

                {/* Mercado */}
                <div className="flex flex-col space-y-1">
                  <label className="text-gray-500 text-[8px] uppercase tracking-wider font-semibold">Mercado</label>
                  <select
                    value={market}
                    onChange={(e) => setMarket(e.target.value as any)}
                    className="bg-[#090b0e] border border-gray-800 rounded px-2 py-1 text-gray-300 focus:outline-none focus:border-indigo-500 text-[9px]"
                  >
                    <option value="crypto">Criptomonedas (Binance)</option>
                    <option value="stocks">Acciones (Alpaca)</option>
                  </select>
                </div>

                {/* Símbolo */}
                <div className="flex flex-col space-y-1">
                  <label className="text-gray-500 text-[8px] uppercase tracking-wider font-semibold">Símbolo (Opcional)</label>
                  <input
                    type="text"
                    placeholder="Ej: BTC/USDT (Vacío = Todos)"
                    value={symbol}
                    onChange={(e) => setSymbol(e.target.value)}
                    className="bg-[#090b0e] border border-gray-800 rounded px-2 py-1 text-gray-300 focus:outline-none focus:border-indigo-500 text-[9px]"
                  />
                </div>

                {/* Sesgo Diario */}
                <div className="flex flex-col space-y-1">
                  <label className="text-gray-500 text-[8px] uppercase tracking-wider font-semibold">Sesgo Diario</label>
                  <select
                    value={dailyBias}
                    onChange={(e) => setDailyBias(e.target.value)}
                    className="bg-[#090b0e] border border-gray-800 rounded px-2 py-1 text-gray-300 focus:outline-none focus:border-indigo-500 text-[9px]"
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
                    value={setup1h}
                    onChange={(e) => setSetup1h(e.target.value)}
                    className="bg-[#090b0e] border border-gray-800 rounded px-2 py-1 text-gray-300 focus:outline-none focus:border-indigo-500 text-[9px]"
                  >
                    <option value="Todos">Todos</option>
                    <option value="Pullback EMA21">Pullback EMA21</option>
                    <option value="Pullback EMA8">Pullback EMA8</option>
                    <option value="Ruptura Nube">Ruptura Nube</option>
                    <option value="Sin Setup">Sin Setup</option>
                  </select>
                </div>

                {/* Score mínimo */}
                <div className="flex flex-col space-y-1">
                  <label className="text-gray-500 text-[8px] uppercase tracking-wider font-semibold">Score Mínimo</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={minScore}
                    onChange={(e) => setMinScore(parseInt(e.target.value) || 0)}
                    className="bg-[#090b0e] border border-gray-800 rounded px-2 py-1 text-gray-300 focus:outline-none focus:border-indigo-500 text-[9px] font-mono"
                  />
                </div>

                {/* RS mínimo */}
                <div className="flex flex-col space-y-1">
                  <label className="text-gray-500 text-[8px] uppercase tracking-wider font-semibold">RS Mínima</label>
                  <input
                    type="number"
                    value={minRs}
                    onChange={(e) => setMinRs(parseFloat(e.target.value) || -100)}
                    className="bg-[#090b0e] border border-gray-800 rounded px-2 py-1 text-gray-300 focus:outline-none focus:border-indigo-500 text-[9px] font-mono"
                  />
                </div>

                {/* Cooldown */}
                <div className="flex flex-col space-y-1">
                  <label className="text-gray-500 text-[8px] uppercase tracking-wider font-semibold">Cooldown (minutos)</label>
                  <input
                    type="number"
                    min="1"
                    value={cooldownMin}
                    onChange={(e) => setCooldownMin(parseInt(e.target.value) || 60)}
                    className="bg-[#090b0e] border border-gray-800 rounded px-2 py-1 text-gray-300 focus:outline-none focus:border-indigo-500 text-[9px] font-mono"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full py-1.5 rounded bg-indigo-600 text-white font-bold hover:bg-indigo-500 transition-colors text-[9px]"
                >
                  Guardar Alerta
                </button>
              </form>
            )}

            {/* Listado de Reglas */}
            <div className="space-y-2">
              <span className="text-gray-500 text-[8px] uppercase tracking-wider font-semibold">Reglas Activas</span>
              {rules.length === 0 ? (
                <div className="text-center py-6 text-gray-600 font-medium">
                  No hay reglas de alertas activas
                </div>
              ) : (
                rules.map((rule) => (
                  <div key={rule.id} className="p-2.5 bg-gray-900/60 border border-gray-850 rounded-lg flex items-start justify-between relative group">
                    <div className="space-y-1">
                      <div className="flex items-center space-x-1.5">
                        <span className="font-bold text-white text-[10px]">
                          {rule.symbol || `Todos (${rule.market === 'crypto' ? 'Cripto' : 'Acciones'})`}
                        </span>
                        <span className="text-[7px] px-1 py-0.2 rounded bg-gray-850 text-gray-400 font-semibold uppercase">
                          {rule.timeframe}
                        </span>
                      </div>

                      <div className="text-[8px] text-gray-500 space-y-0.5">
                        {rule.dailyBias && <div>Bias: <span className="text-gray-300 font-medium">{rule.dailyBias}</span></div>}
                        {rule.setup1h && <div>Setup: <span className="text-gray-300 font-medium">{rule.setup1h}</span></div>}
                        {rule.minScore > 0 && <div>Score Mín: <span className="text-gray-300 font-semibold font-mono">{rule.minScore}</span></div>}
                        {rule.minRs > -100 && <div>RS Mín: <span className="text-gray-300 font-semibold font-mono">{rule.minRs}</span></div>}
                        <div className="flex items-center space-x-1 pt-1 text-[7px] text-indigo-400/70">
                          <Clock size={8} />
                          <span>Cooldown: {rule.cooldownMin}m</span>
                        </div>
                      </div>
                    </div>

                    <button
                      onClick={() => handleDeleteRule(rule.id)}
                      className="text-gray-500 hover:text-red-400 transition-colors p-1"
                      title="Eliminar regla"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
