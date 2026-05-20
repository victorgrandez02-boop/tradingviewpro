import { Candle } from '@trading/shared';
import { calculateSMA } from '@trading/indicators/src/sma';
import { calculateEMA } from '@trading/indicators/src/ema';
import { calculateRSI } from '@trading/indicators/src/rsi';
import { calculateMACD } from '@trading/indicators/src/macd';
import { calculateIchimoku } from '@trading/indicators/src/ichimoku';
import { calculateVWAP } from '@trading/indicators/src/vwap';
import { calculate1DAnchoredMA } from '@trading/indicators/src/anchoredMAs';

// Generar 300 velas mock de 1h (aproximadamente 12.5 días de datos)
const mockCandles: Candle[] = Array.from({ length: 300 }, (_, i) => {
  const basePrice = 100 + Math.sin(i / 5) * 10 + (i * 0.1); // Tendencia levemente alcista con oscilaciones
  return {
    symbol: 'MOCK/USD',
    market: 'crypto',
    timeframe: '1h',
    time: Date.now() - (300 - i) * 60 * 60 * 1000,
    open: basePrice - 0.5,
    high: basePrice + 1.5,
    low: basePrice - 1.0,
    close: basePrice,
    volume: 1000 + (i * 10)
  };
});

function testLocal() {
  console.log("=== INICIANDO PRUEBA LOCAL SIN RED ===");
  console.log(`Generadas ${mockCandles.length} velas mock.`);

  try {
    const sma20 = calculateSMA(mockCandles, 20);
    const ema10 = calculateEMA(mockCandles, 10);
    const rsi14 = calculateRSI(mockCandles, 14);
    const macd = calculateMACD(mockCandles, 12, 26, 9);
    const ichimoku = calculateIchimoku(mockCandles, 9, 26, 52, 26);
    const vwap = calculateVWAP(mockCandles);
    const anchored1D = calculate1DAnchoredMA(mockCandles, 5, 'SMA');

    console.log("\n[Éxito] Todos los indicadores se calcularon correctamente.");
    
    // Mostrar última vela
    const lastIdx = mockCandles.length - 1;
    console.log(`\nÚltimo elemento calculado (Índice ${lastIdx}):`);
    console.log(`Cierre: ${mockCandles[lastIdx].close.toFixed(2)}`);
    console.log(`SMA 20: ${sma20[lastIdx]?.value?.toFixed(2) ?? 'null'}`);
    console.log(`EMA 10: ${ema10[lastIdx]?.value?.toFixed(2) ?? 'null'}`);
    console.log(`RSI 14: ${rsi14[lastIdx]?.value?.toFixed(2) ?? 'null'}`);
    console.log(`MACD: ${macd[lastIdx]?.macd?.toFixed(2) ?? 'null'} | Señal: ${macd[lastIdx]?.signal?.toFixed(2) ?? 'null'} | Histograma: ${macd[lastIdx]?.histogram?.toFixed(2) ?? 'null'}`);
    console.log(`Ichimoku: Tenkan: ${ichimoku[lastIdx]?.tenkan?.toFixed(2) ?? 'null'} | Kijun: ${ichimoku[lastIdx]?.kijun?.toFixed(2) ?? 'null'} | SenkouA: ${ichimoku[lastIdx]?.senkouA?.toFixed(2) ?? 'null'} | SenkouB: ${ichimoku[lastIdx]?.senkouB?.toFixed(2) ?? 'null'}`);
    console.log(`VWAP: ${vwap[lastIdx]?.value?.toFixed(2) ?? 'null'}`);
    console.log(`MA 1D Anclada: ${anchored1D[lastIdx]?.value?.toFixed(2) ?? 'null'}`);

  } catch (err) {
    console.error("Error durante el cálculo de indicadores mock:", err);
  }
  console.log("======================================");
}

testLocal();
