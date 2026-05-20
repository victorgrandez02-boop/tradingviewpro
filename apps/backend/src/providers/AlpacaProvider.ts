import { MarketDataProvider } from './MarketDataProvider';
import { Candle, Timeframe } from '@trading/shared';
import { normalizeSymbolForAlpaca } from '../services/SymbolNormalizer';

export class AlpacaProvider implements MarketDataProvider {
  private apiKey = process.env.ALPACA_API_KEY || '';
  private apiSecret = process.env.ALPACA_API_SECRET || '';

  private mapTimeframe(tf: Timeframe): string {
    const map: Record<Timeframe, string> = {
      '1m': '1Min', '5m': '5Min', '15m': '15Min', '30m': '30Min',
      '1h': '1Hour', '4h': '4Hour', '1d': '1Day', '1w': '1Week'
    };
    return map[tf] || '1Hour';
  }

  async getHistoricalBars(symbol: string, timeframe: Timeframe, from: Date, to: Date): Promise<Candle[]> {
    if (!this.apiKey || !this.apiSecret) {
      console.warn("Alpaca API keys missing. Returning empty array.");
      return [];
    }

    const alpacaSymbol = normalizeSymbolForAlpaca(symbol);
    const timeframeStr = this.mapTimeframe(timeframe);
    const url = `https://data.alpaca.markets/v2/stocks/${alpacaSymbol}/bars?timeframe=${timeframeStr}&start=${from.toISOString()}&end=${to.toISOString()}`;
    
    const response = await fetch(url, {
      headers: {
        'APCA-API-KEY-ID': this.apiKey,
        'APCA-API-SECRET-KEY': this.apiSecret
      }
    });

    if (!response.ok) {
      throw new Error(`Alpaca API error: ${response.statusText}`);
    }

    const data: any = await response.json();
    if (!data.bars) return [];
    
    return data.bars.map((bar: any) => ({
      symbol,
      market: 'stocks',
      timeframe,
      time: new Date(bar.t).getTime(),
      open: bar.o,
      high: bar.h,
      low: bar.l,
      close: bar.c,
      volume: bar.v
    }));
  }

  subscribeBars(symbol: string, timeframe: Timeframe): void {}
  unsubscribeBars(symbol: string, timeframe: Timeframe): void {}
}
