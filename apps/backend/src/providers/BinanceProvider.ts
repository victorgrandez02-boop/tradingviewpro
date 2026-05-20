import { MarketDataProvider } from './MarketDataProvider';
import { Candle, Timeframe } from '@trading/shared';
import { normalizeSymbolForBinance } from '../services/SymbolNormalizer';

export class BinanceProvider implements MarketDataProvider {
  private mapTimeframe(tf: Timeframe): string {
    const map: Record<Timeframe, string> = {
      '1m': '1m', '5m': '5m', '15m': '15m', '30m': '30m',
      '1h': '1h', '4h': '4h', '1d': '1d', '1w': '1w'
    };
    return map[tf] || '1h';
  }

  async getHistoricalBars(symbol: string, timeframe: Timeframe, from: Date, to: Date): Promise<Candle[]> {
    const binanceSymbol = normalizeSymbolForBinance(symbol);
    const interval = this.mapTimeframe(timeframe);
    const url = `https://api.binance.com/api/v3/klines?symbol=${binanceSymbol}&interval=${interval}&startTime=${from.getTime()}&endTime=${to.getTime()}&limit=500`;
    
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Binance API error: ${response.statusText}`);
    }
    
    const data: any[] = await response.json();
    return data.map(kline => ({
      symbol,
      market: 'crypto',
      timeframe,
      time: kline[0],
      open: parseFloat(kline[1]),
      high: parseFloat(kline[2]),
      low: parseFloat(kline[3]),
      close: parseFloat(kline[4]),
      volume: parseFloat(kline[5])
    }));
  }

  subscribeBars(symbol: string, timeframe: Timeframe): void {
    // Preparado para Fase 4
  }

  unsubscribeBars(symbol: string, timeframe: Timeframe): void {
    // Preparado para Fase 4
  }
}
