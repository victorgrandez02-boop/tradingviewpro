import { useState, useEffect } from 'react';
import { Candle } from '@trading/shared';

interface UseMarketDataResult {
  candles: Candle[];
  loading: boolean;
  error: string | null;
  connectionStatus: 'streaming' | 'polling' | 'disconnected';
}

export function useMarketData(symbol: string, market: 'stocks' | 'crypto', timeframe: string): UseMarketDataResult {
  const [candles, setCandles] = useState<Candle[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [connectionStatus, setConnectionStatus] = useState<'streaming' | 'polling' | 'disconnected'>('disconnected');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

    // 1. Fetch histórico inicial mediante API REST
    const fetchHistorical = async () => {
      try {
        const res = await fetch(`${apiUrl}/api/historical?symbol=${encodeURIComponent(symbol)}&market=${market}&timeframe=${timeframe}`);
        if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);
        const data = await res.json();
        
        if (active) {
          if (data.success) {
            setCandles(data.data);
            return data.data as Candle[];
          } else {
            throw new Error(data.error || 'Failed to fetch historical data');
          }
        }
      } catch (err: any) {
        if (active) {
          setError(err.message || 'Error de conexión con el backend');
          setLoading(false);
        }
      }
      return null;
    };

    // Inicializar conexión
    let ws: WebSocket | null = null;
    let pollInterval: NodeJS.Timeout | null = null;

    fetchHistorical().then((initialCandles) => {
      if (!active || !initialCandles) return;
      setLoading(false);

      if (market === 'crypto') {
        // --- STREAMING WS BINANCE REAL ---
        // Normalizar símbolo y timeframe para la conexión WebSocket
        const streamSymbol = symbol.replace('/', '').toLowerCase(); // ej: BTC/USDT -> btcusdt
        const streamInterval = timeframe.toLowerCase(); // ej: 1h -> 1h, 15m -> 15m, 1d -> 1d

        const wsUrl = `wss://stream.binance.com:9443/ws/${streamSymbol}@kline_${streamInterval}`;
        setConnectionStatus('streaming');

        try {
          ws = new WebSocket(wsUrl);

          ws.onmessage = (event) => {
            if (!active) return;
            const message = JSON.parse(event.data);
            if (!message.k) return;

            const kline = message.k;
            const updatedCandle: Candle = {
              symbol,
              market: 'crypto',
              timeframe,
              time: kline.t, // startTime en ms
              open: parseFloat(kline.o),
              high: parseFloat(kline.h),
              low: parseFloat(kline.l),
              close: parseFloat(kline.c),
              volume: parseFloat(kline.v),
            };

            setCandles((prevCandles) => {
              if (prevCandles.length === 0) return [updatedCandle];

              const lastCandle = prevCandles[prevCandles.length - 1];
              // Si coincide la hora de inicio de la vela, actualizamos la vela actual (en vivo)
              if (updatedCandle.time === lastCandle.time) {
                return [...prevCandles.slice(0, -1), updatedCandle];
              }
              // Si es una vela nueva, la agregamos al final
              if (updatedCandle.time > lastCandle.time) {
                return [...prevCandles, updatedCandle];
              }
              return prevCandles;
            });
          };

          ws.onerror = () => {
            console.error('Binance WS error, falling back to polling');
            setConnectionStatus('polling');
          };

          ws.onclose = () => {
            if (active) setConnectionStatus('disconnected');
          };
        } catch (e) {
          console.error('Failed to create WebSocket', e);
          setConnectionStatus('polling');
        }
      } else {
        // --- HYBRID POLLING PARA ACCIONES (ALPACA) ---
        // Polling cada 15 segundos para simular actualizaciones de la vela
        setConnectionStatus('polling');
        pollInterval = setInterval(async () => {
          if (!active) return;
          const freshCandles = await fetchHistorical();
          if (freshCandles && active) {
            setCandles(freshCandles);
          }
        }, 15000);
      }
    });

    return () => {
      active = false;
      if (ws) {
        ws.close();
      }
      if (pollInterval) {
        clearInterval(pollInterval);
      }
    };
  }, [symbol, market, timeframe]);

  return { candles, loading, error, connectionStatus };
}
