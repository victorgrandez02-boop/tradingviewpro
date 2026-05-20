import { Candle } from '@trading/shared';
import { calculateSMA } from './sma';
import { calculateEMA } from './ema';
import { SourceType } from './utils';

export interface AnchoredMAOutput {
  time: number;
  value: number | null;
}

/**
 * Calcula medias móviles ancladas a resolución de 1D sobre datos de menor temporalidad (intradía).
 * Toma las velas de intradía, calcula la vela diaria correspondiente para obtener el MA de 1D,
 * y luego expande de regreso cada valor de MA diario a cada vela intradía que pertenezca a ese día.
 */
export function calculate1DAnchoredMA(
  intradayCandles: Candle[],
  period: number,
  type: 'SMA' | 'EMA' = 'SMA',
  source: SourceType = 'close'
): AnchoredMAOutput[] {
  if (intradayCandles.length === 0) return [];

  // 1. Agrupar velas intradía en velas diarias sintéticas
  const dailyCandleMap = new Map<string, Candle>();
  
  for (const c of intradayCandles) {
    const d = new Date(c.time);
    const dayKey = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
    
    const existing = dailyCandleMap.get(dayKey);
    if (!existing) {
      dailyCandleMap.set(dayKey, {
        symbol: c.symbol,
        market: c.market,
        timeframe: '1d',
        time: new Date(dayKey + 'T00:00:00Z').getTime(),
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
        volume: c.volume
      });
    } else {
      existing.high = Math.max(existing.high, c.high);
      existing.low = Math.min(existing.low, c.low);
      existing.close = c.close;
      existing.volume += c.volume;
    }
  }

  // Convertir mapa a array ordenado
  const dailyCandles = Array.from(dailyCandleMap.values()).sort((a, b) => a.time - b.time);

  // 2. Calcular MA sobre las velas diarias
  let dailyMAValues: { time: number; value: number | null }[] = [];
  if (type === 'SMA') {
    dailyMAValues = calculateSMA(dailyCandles, period, source);
  } else {
    dailyMAValues = calculateEMA(dailyCandles, period, source);
  }

  // Crear mapa de dayKey -> MA Value de la vela diaria ANTERIOR para evitar lookahead bias
  // Es decir, para el día N, proyectamos el valor del indicador calculado hasta el día N-1.
  const maMap = new Map<string, number | null>();
  for (let i = 0; i < dailyCandles.length; i++) {
    const currentDay = dailyCandles[i];
    const d = new Date(currentDay.time);
    const dayKey = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
    
    // El valor a proyectar en dayKey (Día N) es el calculado en el índice i-1 (Día N-1)
    if (i > 0) {
      maMap.set(dayKey, dailyMAValues[i - 1].value);
    } else {
      maMap.set(dayKey, null);
    }
  }

  // 3. Proyectar de regreso cada MA diaria a los registros intradía
  return intradayCandles.map(c => {
    const d = new Date(c.time);
    const dayKey = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
    return {
      time: c.time,
      value: maMap.get(dayKey) ?? null
    };
  });
}
