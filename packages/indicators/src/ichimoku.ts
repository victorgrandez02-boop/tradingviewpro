import { Candle } from '@trading/shared';
import { IchimokuOutput } from './types';

export function calculateIchimoku(
  candles: Candle[],
  tenkanPeriod: number = 9,
  kijunPeriod: number = 26,
  senkouBPeriod: number = 52,
  displacement: number = 26
): IchimokuOutput[] {
  const results: IchimokuOutput[] = [];
  if (candles.length === 0) return [];

  const getHighestHigh = (startIdx: number, period: number): number => {
    let max = -Infinity;
    for (let i = 0; i < period; i++) {
      const idx = startIdx - i;
      if (idx >= 0 && candles[idx].high > max) {
        max = candles[idx].high;
      }
    }
    return max;
  };

  const getLowestLow = (startIdx: number, period: number): number => {
    let min = Infinity;
    for (let i = 0; i < period; i++) {
      const idx = startIdx - i;
      if (idx >= 0 && candles[idx].low < min) {
        min = candles[idx].low;
      }
    }
    return min;
  };

  const tenkanValues: (number | null)[] = [];
  const kijunValues: (number | null)[] = [];
  const senkouBRawValues: (number | null)[] = []; // No desplazado todavía

  // Calcular las líneas crudas por cada índice
  for (let i = 0; i < candles.length; i++) {
    // Tenkan-sen
    if (i >= tenkanPeriod - 1) {
      tenkanValues.push((getHighestHigh(i, tenkanPeriod) + getLowestLow(i, tenkanPeriod)) / 2);
    } else {
      tenkanValues.push(null);
    }

    // Kijun-sen
    if (i >= kijunPeriod - 1) {
      kijunValues.push((getHighestHigh(i, kijunPeriod) + getLowestLow(i, kijunPeriod)) / 2);
    } else {
      kijunValues.push(null);
    }

    // Senkou Span B crudo (antes del desplazamiento futuro)
    if (i >= senkouBPeriod - 1) {
      senkouBRawValues.push((getHighestHigh(i, senkouBPeriod) + getLowestLow(i, senkouBPeriod)) / 2);
    } else {
      senkouBRawValues.push(null);
    }
  }

  // Generar salida desplazando Span A y Span B al futuro (+26), y Chikou al pasado (-26)
  for (let i = 0; i < candles.length; i++) {
    const prevIdx = i - displacement;
    let senkouA: number | null = null;
    let senkouB: number | null = null;

    if (prevIdx >= 0) {
      const prevTenkan = tenkanValues[prevIdx];
      const prevKijun = kijunValues[prevIdx];
      if (prevTenkan !== null && prevKijun !== null) {
        senkouA = (prevTenkan + prevKijun) / 2;
      }
      senkouB = senkouBRawValues[prevIdx];
    }

    const nextIdx = i + displacement;
    const chikou = nextIdx < candles.length ? candles[nextIdx].close : null;

    results.push({
      time: candles[i].time,
      tenkan: tenkanValues[i],
      kijun: kijunValues[i],
      senkouA,
      senkouB,
      chikou
    });
  }

  // Generar las 26 barras futuras (displacement) para graficar la nube proyectada
  if (candles.length > 1) {
    const lastCandle = candles[candles.length - 1];
    const secondLastCandle = candles[candles.length - 2];
    const timeStep = lastCandle.time - secondLastCandle.time; // Intervalo de tiempo aproximado

    for (let f = 1; f <= displacement; f++) {
      const futureTime = lastCandle.time + (timeStep * f);
      // El índice en tenkanValues/kijunValues/senkouBRaw que se proyecta a este punto futuro
      // Ejemplo: para f=1, es el valor calculado en candles.length - 26 (es decir, el de hace 25 periodos desde el final).
      const sourceIdx = (candles.length - displacement) + (f - 1);
      
      let senkouA: number | null = null;
      let senkouB: number | null = null;

      if (sourceIdx >= 0 && sourceIdx < candles.length) {
        const tVal = tenkanValues[sourceIdx];
        const kVal = kijunValues[sourceIdx];
        if (tVal !== null && kVal !== null) {
          senkouA = (tVal + kVal) / 2;
        }
        senkouB = senkouBRawValues[sourceIdx];
      }

      results.push({
        time: futureTime,
        tenkan: null,
        kijun: null,
        senkouA,
        senkouB,
        chikou: null
      });
    }
  }

  return results;
}
