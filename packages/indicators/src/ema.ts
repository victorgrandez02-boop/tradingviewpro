import { Candle } from '@trading/shared';
import { EMAOutput } from './types';
import { extractPrices, SourceType } from './utils';

export function calculateEMA(candles: Candle[], period: number, source: SourceType = 'close'): EMAOutput[] {
  const prices = extractPrices(candles, source);
  const results: EMAOutput[] = [];
  
  if (prices.length === 0) return [];

  const k = 2 / (period + 1);
  let emaValue = 0;

  // El primer valor de la EMA es típicamente una SMA de los primeros periodos
  let sum = 0;
  for (let i = 0; i < prices.length; i++) {
    if (i < period - 1) {
      sum += prices[i];
      results.push({ time: candles[i].time, value: null });
    } else if (i === period - 1) {
      sum += prices[i];
      emaValue = sum / period;
      results.push({ time: candles[i].time, value: emaValue });
    } else {
      emaValue = prices[i] * k + emaValue * (1 - k);
      results.push({ time: candles[i].time, value: emaValue });
    }
  }

  return results;
}
