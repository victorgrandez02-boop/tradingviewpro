import { Candle, Timeframe } from '@trading/shared';

export interface MarketDataProvider {
  getHistoricalBars(symbol: string, timeframe: Timeframe, from: Date, to: Date): Promise<Candle[]>;
  subscribeBars(symbol: string, timeframe: Timeframe): void;
  unsubscribeBars(symbol: string, timeframe: Timeframe): void;
}
