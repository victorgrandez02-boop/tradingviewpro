import { Candle } from '@trading/shared';

export type SourceType = 'close' | 'open' | 'high' | 'low' | 'hl2' | 'hlc3' | 'ohlc4';

export function extractPrices(candles: Candle[], source: SourceType = 'close'): number[] {
  return candles.map(c => {
    switch (source) {
      case 'open': return c.open;
      case 'high': return c.high;
      case 'low': return c.low;
      case 'hl2': return (c.high + c.low) / 2;
      case 'hlc3': return (c.high + c.low + c.close) / 3;
      case 'ohlc4': return (c.open + c.high + c.low + c.close) / 4;
      case 'close':
      default:
        return c.close;
    }
  });
}

export function hasMinimumLength(candles: Candle[], min: number): boolean {
  return candles.length >= min;
}
