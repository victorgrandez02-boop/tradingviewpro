import { BinanceProvider } from '../providers/BinanceProvider';
import { AlpacaProvider } from '../providers/AlpacaProvider';
import { Candle, Timeframe, Market } from '@trading/shared';

export class MarketDataService {
  private binance = new BinanceProvider();
  private alpaca = new AlpacaProvider();

  async getHistorical(symbol: string, market: Market, timeframe: Timeframe, from: Date, to: Date): Promise<Candle[]> {
    if (market === 'crypto') {
      return this.binance.getHistoricalBars(symbol, timeframe, from, to);
    } else {
      return this.alpaca.getHistoricalBars(symbol, timeframe, from, to);
    }
  }
}
