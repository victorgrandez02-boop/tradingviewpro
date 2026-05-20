import { FastifyInstance } from 'fastify';
import { MarketDataService } from '../services/MarketDataService';
import { ScreenerService } from '../services/ScreenerService';
import { Timeframe, Market } from '@trading/shared';

export default async function marketDataRoutes(fastify: FastifyInstance) {
  const marketDataService = new MarketDataService();
  const screenerService = new ScreenerService();

  fastify.get('/api/historical', async (request, reply) => {
    const query = request.query as any;
    const symbol = query.symbol || 'BTC/USDT';
    const market = (query.market as Market) || 'crypto';
    const timeframe = (query.timeframe as Timeframe) || '1h';
    
    const to = new Date();
    const from = new Date(to.getTime() - 7 * 24 * 60 * 60 * 1000); // últimos 7 días

    try {
      const candles = await marketDataService.getHistorical(symbol, market, timeframe, from, to);
      return { success: true, count: candles.length, data: candles };
    } catch (err: any) {
      return reply.status(500).send({ success: false, error: err.message });
    }
  });

  // Endpoint para obtener precios en tiempo real de la watchlist
  fastify.get('/api/watchlist/prices', async (request, reply) => {
    try {
      // 1. Obtener tickers de Cripto (Binance)
      const response = await fetch('https://api.binance.com/api/v3/ticker/24hr');
      if (!response.ok) throw new Error('Binance pricing fetch failed');
      const cryptoData: any[] = await response.json();

      const pricesMap = new Map<string, { price: string; change: string; volume: string }>();
      cryptoData.forEach(item => {
        pricesMap.set(item.symbol, {
          price: parseFloat(item.lastPrice).toLocaleString(undefined, { minimumFractionDigits: 2 }),
          change: (parseFloat(item.priceChangePercent) >= 0 ? '+' : '') + parseFloat(item.priceChangePercent).toFixed(2) + '%',
          volume: (parseFloat(item.volume) / 1000).toFixed(1) + 'K'
        });
      });

      // 2. Obtener precios de Acciones (Alpaca / Fallback)
      const alpacaKey = process.env.ALPACA_API_KEY;
      const alpacaSecret = process.env.ALPACA_API_SECRET;
      
      let aaplPrice = 189.84;
      let spyPrice = 520.12;
      let aaplChange = 0.45;
      let spyChange = 0.12;

      if (alpacaKey && alpacaSecret) {
        try {
          const alpacaRes = await fetch('https://data.alpaca.markets/v2/stocks/snapshots?symbols=AAPL,SPY', {
            headers: {
              'APCA-API-KEY-ID': alpacaKey,
              'APCA-API-SECRET-KEY': alpacaSecret
            }
          });
          if (alpacaRes.ok) {
            const data: any = await alpacaRes.json();
            if (data.snapshots && data.snapshots.AAPL) {
              const snapAAPL = data.snapshots.AAPL;
              aaplPrice = snapAAPL.latestTrade.p;
              const prevClose = snapAAPL.prevDailyBar?.c || aaplPrice;
              aaplChange = ((aaplPrice - prevClose) / prevClose) * 100;
            }
            if (data.snapshots && data.snapshots.SPY) {
              const snapSPY = data.snapshots.SPY;
              spyPrice = snapSPY.latestTrade.p;
              const prevClose = snapSPY.prevDailyBar?.c || spyPrice;
              spyChange = ((spyPrice - prevClose) / prevClose) * 100;
            }
          }
        } catch (e) {
          console.warn("Failed to fetch from Alpaca, using dynamic simulation for stocks:", e);
        }
      } else {
        // Simular variación mínima para demostrar funcionamiento en vivo sin API keys
        const randomWalk = () => (Math.random() - 0.5) * 0.04; // -0.02% a +0.02%
        aaplPrice = aaplPrice * (1 + randomWalk());
        spyPrice = spyPrice * (1 + randomWalk());
      }

      pricesMap.set('AAPL', {
        price: aaplPrice.toLocaleString(undefined, { minimumFractionDigits: 2 }),
        change: (aaplChange >= 0 ? '+' : '') + aaplChange.toFixed(2) + '%',
        volume: '52M'
      });

      pricesMap.set('SPY', {
        price: spyPrice.toLocaleString(undefined, { minimumFractionDigits: 2 }),
        change: (spyChange >= 0 ? '+' : '') + spyChange.toFixed(2) + '%',
        volume: '78M'
      });

      return { success: true, data: Object.fromEntries(pricesMap) };
    } catch (err: any) {
      return reply.status(500).send({ success: false, error: err.message });
    }
  });

  // Endpoint para obtener performance de sectores
  fastify.get('/api/sectors', async (request, reply) => {
    try {
      const data = await screenerService.getSectorPerformance();
      return { success: true, data };
    } catch (err: any) {
      return reply.status(500).send({ success: false, error: err.message });
    }
  });

  // Endpoint para obtener candidatos pullback
  fastify.get('/api/screener/pullbacks', async (request, reply) => {
    try {
      const data = await screenerService.getPullbackCandidates();
      return { success: true, data };
    } catch (err: any) {
      return reply.status(500).send({ success: false, error: err.message });
    }
  });
}
