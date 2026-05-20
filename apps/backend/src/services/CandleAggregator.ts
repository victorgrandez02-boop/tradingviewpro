import { Candle, Timeframe } from '@trading/shared';

export class CandleAggregator {
  static getBucketMs(tf: Timeframe): number | null {
    const map: Record<string, number> = {
      '1m': 60 * 1000,
      '5m': 5 * 60 * 1000,
      '15m': 15 * 60 * 1000,
      '30m': 30 * 60 * 1000,
      '1h': 60 * 60 * 1000,
      '4h': 4 * 60 * 60 * 1000,
      '1d': 24 * 60 * 60 * 1000,
      '1w': 7 * 24 * 60 * 60 * 1000
    };
    return map[tf] || null;
  }

  static aggregate(sourceCandles: Candle[], targetTimeframe: Timeframe): Candle[] {
    if (sourceCandles.length === 0) return [];

    const bucketMs = this.getBucketMs(targetTimeframe);
    // Si no hay mapeo válido o el bucket es igual o menor a 1m (que es la base normal), retornamos igual.
    // Para simplificar: si no sabemos agregar ese TF, devolvemos las originales.
    if (!bucketMs) return sourceCandles;

    const aggregated: Candle[] = [];
    let currentBucketStart = -1;
    let currentCandle: Candle | null = null;

    // Asumimos que sourceCandles viene ordenado temporalmente de más antiguo a más reciente
    for (const candle of sourceCandles) {
      // Calcular el inicio del bucket (alineado a UTC epoch)
      const bucketStart = Math.floor(candle.time / bucketMs) * bucketMs;

      if (bucketStart !== currentBucketStart) {
        // Empieza un nuevo bucket
        if (currentCandle) {
          aggregated.push(currentCandle);
        }
        currentBucketStart = bucketStart;
        currentCandle = {
          symbol: candle.symbol,
          market: candle.market,
          timeframe: targetTimeframe,
          time: bucketStart,
          open: candle.open,
          high: candle.high,
          low: candle.low,
          close: candle.close,
          volume: candle.volume
        };
      } else if (currentCandle) {
        // Actualizar el bucket actual
        currentCandle.high = Math.max(currentCandle.high, candle.high);
        currentCandle.low = Math.min(currentCandle.low, candle.low);
        currentCandle.close = candle.close;
        currentCandle.volume += candle.volume;
      }
    }

    if (currentCandle) {
      aggregated.push(currentCandle);
    }

    return aggregated;
  }
}
