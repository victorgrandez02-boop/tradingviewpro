import { Candle } from '@trading/shared';
import { RSIOutput } from './types';

export function calculateRSI(candles: Candle[], period: number = 14): RSIOutput[] {
  const results: RSIOutput[] = [];
  if (candles.length === 0) return [];

  let avgGain = 0;
  let avgLoss = 0;

  for (let i = 0; i < candles.length; i++) {
    if (i === 0) {
      results.push({ time: candles[i].time, value: null });
      continue;
    }

    const change = candles[i].close - candles[i - 1].close;
    const gain = change > 0 ? change : 0;
    const loss = change < 0 ? -change : 0;

    if (i < period) {
      avgGain += gain;
      avgLoss += loss;
      results.push({ time: candles[i].time, value: null });
      
      // Inicializar promedios móviles simples al alcanzar exactamente el período
      if (i === period - 1) {
        avgGain = avgGain / period;
        avgLoss = avgLoss / period;
      }
    } else {
      // Suavizado Wilder
      avgGain = (avgGain * (period - 1) + gain) / period;
      avgLoss = (avgLoss * (period - 1) + loss) / period;

      if (avgLoss === 0) {
        results.push({ time: candles[i].time, value: 100 });
      } else {
        const rs = avgGain / avgLoss;
        const rsi = 100 - (100 / (1 + rs));
        results.push({ time: candles[i].time, value: rsi });
      }
    }
  }

  return results;
}
