import { FastifyInstance } from 'fastify';
import { BinanceProvider } from '../providers/BinanceProvider';
import { AlpacaProvider } from '../providers/AlpacaProvider';
import { Candle } from '@trading/shared';
import { calculateSMA } from '@trading/indicators/src/sma';
import { calculateEMA } from '@trading/indicators/src/ema';
import { calculateIchimoku } from '@trading/indicators/src/ichimoku';

export interface ScreenerItem {
  symbol: string;
  market: 'stocks' | 'crypto';
  timeframe: string;
  price: number;
  changePercent: number;
  volume: number;
  volumeFormatted: string;
  benchmark: string;
  rs: number;
  dailyBias: 'Alcista' | 'Bajista' | 'Neutro';
  setup1h: 'Pullback EMA21' | 'Pullback EMA8' | 'Ruptura Nube' | 'Sin Setup';
  scoreContext: number;
  scoreSetup: number;
  scoreTotal: number;
  dataType: 'real' | 'fallback' | 'partial';
}

const CRYPTO_UNIVERSE = [
  'BTC/USDT',
  'ETH/USDT',
  'SOL/USDT',
  'ADA/USDT',
  'DOT/USDT',
  'DOGE/USDT',
  'LINK/USDT',
  'AVAX/USDT',
  'NEAR/USDT',
  'UNI/USDT'
];

const STOCKS_UNIVERSE = [
  'AAPL',
  'MSFT',
  'GOOGL',
  'AMZN',
  'NVDA',
  'TSLA',
  'META',
  'NFLX',
  'SPY',
  'QQQ'
];

const STOCKS_BASE_PRICES: Record<string, number> = {
  AAPL: 189.50,
  MSFT: 420.30,
  GOOGL: 175.40,
  AMZN: 185.20,
  NVDA: 920.10,
  TSLA: 178.60,
  META: 475.20,
  NFLX: 610.40,
  SPY: 520.10,
  QQQ: 440.50
};

const binanceProvider = new BinanceProvider();
const alpacaProvider = new AlpacaProvider();

function generateSyntheticCandles(symbol: string, timeframe: '1d' | '1h', count: number): Candle[] {
  const candles: Candle[] = [];
  const basePrice = STOCKS_BASE_PRICES[symbol] || 150.00;
  const seed = symbol.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
  
  const stepMs = timeframe === '1d' ? 24 * 60 * 60 * 1000 : 60 * 60 * 1000;
  let nowMs = Date.now() - count * stepMs;

  let currentPrice = basePrice;
  for (let i = 0; i < count; i++) {
    const time = nowMs + i * stepMs;
    const wave = Math.sin((seed + i) * 0.12) * 1.6;
    const noise = Math.cos((seed * 3 + i) * 0.35) * 0.55;
    const change = (wave + noise) / 100;
    
    const open = currentPrice;
    const close = currentPrice * (1 + change);
    const high = Math.max(open, close) * (1 + 0.005);
    const low = Math.min(open, close) * (1 - 0.005);
    const volume = Math.abs(Math.sin(seed + i)) * 5000000 + 1000000;

    candles.push({
      symbol,
      market: 'stocks',
      timeframe,
      time,
      open,
      high,
      low,
      close,
      volume
    });

    currentPrice = close;
  }
  return candles;
}

export async function getScreenerDataset(market: 'crypto' | 'stocks'): Promise<ScreenerItem[]> {
  const universe = market === 'crypto' ? CRYPTO_UNIVERSE : STOCKS_UNIVERSE;
  const benchmarkSymbol = market === 'crypto' ? 'BTC/USDT' : 'SPY';

  // Verificar existencia de claves de Alpaca para Stocks
  const hasAlpacaKeys = !!(process.env.ALPACA_API_KEY && process.env.ALPACA_API_SECRET);

  // 1. Cargar velas del benchmark para Fuerza Relativa
  let benchmarkDaily: Candle[] = [];
  try {
    if (market === 'crypto') {
      const to = new Date();
      const from = new Date(to.getTime() - 40 * 24 * 60 * 60 * 1000);
      benchmarkDaily = await binanceProvider.getHistoricalBars(benchmarkSymbol, '1d', from, to);
    } else {
      if (hasAlpacaKeys) {
        const to = new Date();
        const from = new Date(to.getTime() - 40 * 24 * 60 * 60 * 1000);
        benchmarkDaily = await alpacaProvider.getHistoricalBars(benchmarkSymbol, '1d', from, to);
      } else {
        benchmarkDaily = generateSyntheticCandles(benchmarkSymbol, '1d', 50);
      }
    }
  } catch (err) {
    console.warn(`Failed to fetch benchmark daily bars. Using synthetic fallback.`, err);
    benchmarkDaily = generateSyntheticCandles(benchmarkSymbol, '1d', 50);
  }

  let benchmarkReturn20d = 0;
  if (benchmarkDaily.length >= 21) {
    const latestBench = benchmarkDaily[benchmarkDaily.length - 1].close;
    const prevBench = benchmarkDaily[benchmarkDaily.length - 21].close;
    benchmarkReturn20d = ((latestBench - prevBench) / prevBench) * 100;
  }

  const items: ScreenerItem[] = [];

  // 2. Procesar activos del universo
  for (const symbol of universe) {
    try {
      let dailyCandles: Candle[] = [];
      let hourlyCandles: Candle[] = [];
      let itemDataType: 'real' | 'fallback' = 'real';

      if (market === 'crypto') {
        const to = new Date();
        const fromDaily = new Date(to.getTime() - 300 * 24 * 60 * 60 * 1000);
        dailyCandles = await binanceProvider.getHistoricalBars(symbol, '1d', fromDaily, to);

        const fromHourly = new Date(to.getTime() - 6 * 24 * 60 * 60 * 1000);
        hourlyCandles = await binanceProvider.getHistoricalBars(symbol, '1h', fromHourly, to);
      } else {
        // Stocks
        if (hasAlpacaKeys) {
          try {
            const to = new Date();
            const fromDaily = new Date(to.getTime() - 300 * 24 * 60 * 60 * 1000);
            dailyCandles = await alpacaProvider.getHistoricalBars(symbol, '1d', fromDaily, to);

            const fromHourly = new Date(to.getTime() - 8 * 24 * 60 * 60 * 1000);
            hourlyCandles = await alpacaProvider.getHistoricalBars(symbol, '1h', fromHourly, to);
          } catch (err) {
            console.warn(`Alpaca query failed for ${symbol}, falling back to synthetic.`, err);
            dailyCandles = generateSyntheticCandles(symbol, '1d', 250);
            hourlyCandles = generateSyntheticCandles(symbol, '1h', 100);
            itemDataType = 'fallback';
          }
        } else {
          dailyCandles = generateSyntheticCandles(symbol, '1d', 250);
          hourlyCandles = generateSyntheticCandles(symbol, '1h', 100);
          itemDataType = 'fallback';
        }
      }

      if (dailyCandles.length < 200 || hourlyCandles.length < 50) {
        continue;
      }

      // --- CÁLCULO MÉTRICAS DIARIAS ---
      const lastCandleDaily = dailyCandles[dailyCandles.length - 1];
      const prevCandleDaily = dailyCandles[dailyCandles.length - 2] || lastCandleDaily;
      const currentPrice = lastCandleDaily.close;
      const changePercent = ((currentPrice - prevCandleDaily.close) / prevCandleDaily.close) * 100;

      // Indicadores Diarios
      const ema8Daily = calculateEMA(dailyCandles, 8);
      const ema21Daily = calculateEMA(dailyCandles, 21);
      const sma50Daily = calculateSMA(dailyCandles, 50);
      const sma200Daily = calculateSMA(dailyCandles, 200);
      const ichimokuDaily = calculateIchimoku(dailyCandles);

      const valEma8D = ema8Daily[ema8Daily.length - 1]?.value ?? currentPrice;
      const valEma21D = ema21Daily[ema21Daily.length - 1]?.value ?? currentPrice;
      const valSma50D = sma50Daily[sma50Daily.length - 1]?.value ?? currentPrice;
      const valSma200D = sma200Daily[sma200Daily.length - 1]?.value ?? currentPrice;

      const ichiD = ichimokuDaily[dailyCandles.length - 1];
      let dailyBias: 'Alcista' | 'Bajista' | 'Neutro' = 'Neutro';
      let ichiDailyCond: 'above_cloud' | 'inside_cloud' | 'below_cloud' = 'inside_cloud';

      if (ichiD && ichiD.senkouA !== null && ichiD.senkouB !== null) {
        const maxCloud = Math.max(ichiD.senkouA, ichiD.senkouB);
        const minCloud = Math.min(ichiD.senkouA, ichiD.senkouB);
        if (currentPrice > maxCloud) {
          ichiDailyCond = 'above_cloud';
        } else if (currentPrice < minCloud) {
          ichiDailyCond = 'below_cloud';
        }
      }

      // Sesgo Diario
      if (currentPrice > valSma200D && ichiDailyCond === 'above_cloud') {
        dailyBias = 'Alcista';
      } else if (currentPrice < valSma200D && ichiDailyCond === 'below_cloud') {
        dailyBias = 'Bajista';
      }

      // Fuerza Relativa (RS vs Benchmark)
      let assetReturn20d = 0;
      if (dailyCandles.length >= 21) {
        const price20dAgo = dailyCandles[dailyCandles.length - 21].close;
        assetReturn20d = ((currentPrice - price20dAgo) / price20dAgo) * 100;
      }
      const rs = assetReturn20d - benchmarkReturn20d;

      // --- CÁLCULO MÉTRICAS 1H ---
      const lastCandle1h = hourlyCandles[hourlyCandles.length - 1];
      const price1h = lastCandle1h.close;
      const ema8_1h = calculateEMA(hourlyCandles, 8);
      const ema21_1h = calculateEMA(hourlyCandles, 21);
      const sma50_1h = calculateSMA(hourlyCandles, 50);
      const ichimoku1h = calculateIchimoku(hourlyCandles);

      const valEma8_1h = ema8_1h[ema8_1h.length - 1]?.value ?? price1h;
      const valEma21_1h = ema21_1h[ema21_1h.length - 1]?.value ?? price1h;
      const valSma50_1h = sma50_1h[sma50_1h.length - 1]?.value ?? price1h;

      const ichi1hCurrent = ichimoku1h[hourlyCandles.length - 1];
      let ichi1hCond: 'above_cloud' | 'inside_cloud' | 'below_cloud' = 'inside_cloud';
      if (ichi1hCurrent && ichi1hCurrent.senkouA !== null && ichi1hCurrent.senkouB !== null) {
        const maxCloud = Math.max(ichi1hCurrent.senkouA, ichi1hCurrent.senkouB);
        const minCloud = Math.min(ichi1hCurrent.senkouA, ichi1hCurrent.senkouB);
        if (price1h > maxCloud) {
          ichi1hCond = 'above_cloud';
        } else if (price1h < minCloud) {
          ichi1hCond = 'below_cloud';
        }
      }

      // Ruptura de nube reciente en 1H
      let breakout1h = false;
      for (let k = 1; k <= 5; k++) {
        const idx = hourlyCandles.length - k;
        if (idx >= 0) {
          const ichiK = ichimoku1h[idx];
          const candleK = hourlyCandles[idx];
          if (ichiK && ichiK.senkouA !== null && ichiK.senkouB !== null) {
            const maxCloudK = Math.max(ichiK.senkouA, ichiK.senkouB);
            if (candleK.close <= maxCloudK && price1h > maxCloudK) {
              breakout1h = true;
              break;
            }
          }
        }
      }

      // Pullback en 1H
      const distEma21_1h = ((price1h - valEma21_1h) / valEma21_1h) * 100;
      const distEma8_1h = ((price1h - valEma8_1h) / valEma8_1h) * 100;

      let setup1h: 'Pullback EMA21' | 'Pullback EMA8' | 'Ruptura Nube' | 'Sin Setup' = 'Sin Setup';
      if (price1h > valSma50_1h) {
        if (distEma21_1h >= -0.3 && distEma21_1h <= 0.6) {
          setup1h = 'Pullback EMA21';
        } else if (distEma8_1h >= -0.3 && distEma8_1h <= 0.5) {
          setup1h = 'Pullback EMA8';
        } else if (breakout1h) {
          setup1h = 'Ruptura Nube';
        }
      }

      // --- CÁLCULO DEL SCORE COMPUESTO ---
      let scoreContext = 0;
      if (currentPrice > valSma200D) scoreContext += 15;
      if (ichiDailyCond === 'above_cloud') scoreContext += 15;
      if (currentPrice > valSma50D) scoreContext += 5;
      if (rs > 0) scoreContext += 10;
      if (rs > 5.0) scoreContext += 5;

      let scoreSetup = 0;
      if (setup1h === 'Pullback EMA21') scoreSetup += 25;
      else if (setup1h === 'Pullback EMA8') scoreSetup += 15;
      else if (setup1h === 'Ruptura Nube') scoreSetup += 15;

      if (ichi1hCond === 'above_cloud') scoreSetup += 10;
      if (breakout1h) scoreSetup += 15;

      scoreContext = Math.min(50, scoreContext);
      scoreSetup = Math.min(50, scoreSetup);
      const scoreTotal = scoreContext + scoreSetup;

      const volumeFormatted = lastCandleDaily.volume >= 1000000 
        ? (lastCandleDaily.volume / 1000000).toFixed(1) + 'M' 
        : (lastCandleDaily.volume / 1000).toFixed(1) + 'K';

      items.push({
        symbol,
        market: market as 'stocks' | 'crypto',
        timeframe: '1d', // default Daily timeframe in V1
        price: currentPrice,
        changePercent,
        volume: lastCandleDaily.volume,
        volumeFormatted,
        benchmark: benchmarkSymbol,
        rs,
        dailyBias,
        setup1h,
        scoreContext,
        scoreSetup,
        scoreTotal,
        dataType: itemDataType
      });

    } catch (err) {
      console.error(`Indicator calculation failed for ${symbol}:`, err);
    }
  }

  // ORDENACIÓN CON PRIORIZACIÓN DE DATOS REALES:
  // 1. Datos reales arriba, fallbacks/sintéticos al fondo.
  // 2. Dentro de cada grupo, ordenar por scoreTotal descendente.
  items.sort((a, b) => {
    if (a.dataType === 'real' && b.dataType !== 'real') return -1;
    if (a.dataType !== 'real' && b.dataType === 'real') return 1;
    return b.scoreTotal - a.scoreTotal;
  });

  return items;
}

export default async function screenerRoutes(fastify: FastifyInstance) {
  // GET /api/screener/universe
  fastify.get('/api/screener/universe', async (request, reply) => {
    return {
      success: true,
      data: {
        crypto: CRYPTO_UNIVERSE,
        stocks: STOCKS_UNIVERSE
      }
    };
  });

  // GET /api/screener/dataset
  fastify.get('/api/screener/dataset', async (request, reply) => {
    const query = request.query as any;
    const market = query.market || 'crypto';

    try {
      const items = await getScreenerDataset(market as 'crypto' | 'stocks');
      return {
        success: true,
        data: items
      };
    } catch (err: any) {
      return reply.status(500).send({ success: false, error: err.message });
    }
  });
}
