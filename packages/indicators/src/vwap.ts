import { Candle } from '@trading/shared';
import { VWAPOutput } from './types';

/**
 * Calcula el VWAP diario acumulado (se reinicia al iniciar cada día UTC).
 * También permite un anclaje opcional (anchoredTimestamp) a partir del cual acumula.
 */
export function calculateVWAP(candles: Candle[], anchoredTimestamp?: number): VWAPOutput[] {
  const results: VWAPOutput[] = [];
  if (candles.length === 0) return [];

  let sumPriceVolume = 0;
  let sumVolume = 0;
  let lastDayString = '';

  for (const candle of candles) {
    const date = new Date(candle.time);
    const dayString = `${date.getUTCFullYear()}-${date.getUTCMonth()}-${date.getUTCDate()}`;

    // Si se pasa un anchoredTimestamp, el cálculo se reinicia (o empieza) en ese timestamp exacto o posterior.
    const isAfterAnchor = anchoredTimestamp ? candle.time >= anchoredTimestamp : true;
    const isAnchorTrigger = anchoredTimestamp && candle.time >= anchoredTimestamp && (results.length === 0 || results[results.length - 1].value === null);

    // Condición de reinicio diario (si no es VWAP anclado a un punto específico)
    const isNewDay = !anchoredTimestamp && dayString !== lastDayString;

    if (isNewDay || isAnchorTrigger) {
      sumPriceVolume = 0;
      sumVolume = 0;
      lastDayString = dayString;
    }

    if (isAfterAnchor) {
      const typicalPrice = (candle.high + candle.low + candle.close) / 3;
      sumPriceVolume += typicalPrice * candle.volume;
      sumVolume += candle.volume;

      results.push({
        time: candle.time,
        value: sumVolume > 0 ? sumPriceVolume / sumVolume : typicalPrice
      });
    } else {
      results.push({
        time: candle.time,
        value: null
      });
    }
  }

  return results;
}
