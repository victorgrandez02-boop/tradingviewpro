import { Candle } from '@trading/shared';
import { SMAOutput } from './types';
import { extractPrices, SourceType } from './utils';

export function calculateSMA(candles: Candle[], period: number, source: SourceType = 'close'): SMAOutput[] {
  const prices = extractPrices(candles, source);
  const results: SMAOutput[] = [];

  for (let i = 0; i < candles.length; i++) {
    if (i < period - 1) {
      results.push({ time: candles[i].time, value: null });
      continue;
    }

    let sum = 0;
    for (let j = 0; j < period; j++) {
      sum += prices[i - j];
    }
    results.push({ time: candles[i].time, value: sum / period });
  }

  return results;
}
