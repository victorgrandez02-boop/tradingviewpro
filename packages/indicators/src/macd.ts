import { Candle } from '@trading/shared';
import { MACDOutput } from './types';
import { calculateEMA } from './ema';

export function calculateMACD(
  candles: Candle[],
  fastPeriod: number = 12,
  slowPeriod: number = 26,
  signalPeriod: number = 9
): MACDOutput[] {
  const results: MACDOutput[] = [];
  if (candles.length === 0) return [];

  const fastEMA = calculateEMA(candles, fastPeriod);
  const slowEMA = calculateEMA(candles, slowPeriod);

  // Calcular línea MACD = FastEMA - SlowEMA
  const macdValues: { time: number; value: number | null }[] = [];
  for (let i = 0; i < candles.length; i++) {
    const fVal = fastEMA[i].value;
    const sVal = slowEMA[i].value;

    if (fVal !== null && sVal !== null) {
      macdValues.push({ time: candles[i].time, value: fVal - sVal });
    } else {
      macdValues.push({ time: candles[i].time, value: null });
    }
  }

  // Línea de señal: EMA de la línea MACD
  // Para calcular la EMA de la línea MACD de forma pura: creamos velas dummy que tengan de "close" el valor MACD
  const dummyCandles: Candle[] = macdValues.map((mv, idx) => ({
    symbol: candles[idx].symbol,
    market: candles[idx].market,
    timeframe: candles[idx].timeframe,
    time: mv.time,
    open: mv.value ?? 0,
    high: mv.value ?? 0,
    low: mv.value ?? 0,
    close: mv.value ?? 0,
    volume: 0
  }));

  // Calculamos la EMA del MACD
  // Nota: calculateEMA asignará null a los índices donde no existan suficientes elementos de MACD definidos
  // Ocuparemos la porción válida filtrando nulos para que la EMA de señal comience adecuadamente
  const validMacdStartIndex = macdValues.findIndex(mv => mv.value !== null);
  const signalEMAValues: (number | null)[] = new Array(candles.length).fill(null);

  if (validMacdStartIndex !== -1) {
    const sliceCandles = dummyCandles.slice(validMacdStartIndex);
    const emaSlice = calculateEMA(sliceCandles, signalPeriod);
    for (let i = 0; i < emaSlice.length; i++) {
      signalEMAValues[validMacdStartIndex + i] = emaSlice[i].value;
    }
  }

  // Generar salida alineada
  for (let i = 0; i < candles.length; i++) {
    const macdLineVal = macdValues[i].value;
    const signalLineVal = signalEMAValues[i];
    const histogramVal = (macdLineVal !== null && signalLineVal !== null) ? macdLineVal - signalLineVal : null;

    results.push({
      time: candles[i].time,
      macd: macdLineVal,
      signal: signalLineVal,
      histogram: histogramVal
    });
  }

  return results;
}
