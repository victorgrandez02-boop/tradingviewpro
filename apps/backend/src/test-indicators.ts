import { MarketDataService } from './services/MarketDataService';
import { calculateSMA } from '@trading/indicators/src/sma';
import { calculateEMA } from '@trading/indicators/src/ema';
import { calculateRSI } from '@trading/indicators/src/rsi';
import { calculateMACD } from '@trading/indicators/src/macd';
import { calculateIchimoku } from '@trading/indicators/src/ichimoku';
import { calculateVWAP } from '@trading/indicators/src/vwap';
import { calculate1DAnchoredMA } from '@trading/indicators/src/anchoredMAs';

async function testIndicators() {
  const service = new MarketDataService();
  const to = new Date();
  // 500 horas son aprox 20 días de datos para rellenar SMA 200 sin problemas
  const from = new Date(to.getTime() - 25 * 24 * 60 * 60 * 1000); 

  console.log("=== TEST DE MOTOR DE INDICADORES ===");
  console.log("Descargando 1h BTC/USDT desde Binance...");

  try {
    const candles = await service.getHistorical('BTC/USDT', 'crypto', '1h', from, to);
    console.log(`Descargadas ${candles.length} velas.`);

    if (candles.length === 0) {
      console.error("No se pudieron descargar velas.");
      return;
    }

    console.log("\nCalculando indicadores...");
    const sma200 = calculateSMA(candles, 200);
    const ema21 = calculateEMA(candles, 21);
    const rsi14 = calculateRSI(candles, 14);
    const macd = calculateMACD(candles, 12, 26, 9);
    const ichimoku = calculateIchimoku(candles);
    const vwap = calculateVWAP(candles);
    const anchored1D = calculate1DAnchoredMA(candles, 8, 'EMA');

    // Imprimir las últimas 3 velas y sus indicadores correspondientes
    console.log("\nÚltimos valores calculados:");
    for (let i = candles.length - 3; i < candles.length; i++) {
      if (i < 0) continue;
      const dateStr = new Date(candles[i].time).toISOString();
      console.log(`\n--- Vela [${i}] | Tiempo: ${dateStr} | Cierre: ${candles[i].close} ---`);
      console.log(`SMA 200:   ${sma200[i]?.value !== null ? sma200[i].value?.toFixed(2) : 'null'}`);
      console.log(`EMA 21:    ${ema21[i]?.value !== null ? ema21[i].value?.toFixed(2) : 'null'}`);
      console.log(`RSI 14:    ${rsi14[i]?.value !== null ? rsi14[i].value?.toFixed(2) : 'null'}`);
      console.log(`MACD:      ${macd[i]?.macd !== null ? macd[i].macd?.toFixed(2) : 'null'} | Señal: ${macd[i]?.signal !== null ? macd[i].signal?.toFixed(2) : 'null'} | Histograma: ${macd[i]?.histogram !== null ? macd[i].histogram?.toFixed(2) : 'null'}`);
      console.log(`Ichimoku:  Tenkan: ${ichimoku[i]?.tenkan?.toFixed(2) ?? 'null'} | Kijun: ${ichimoku[i]?.kijun?.toFixed(2) ?? 'null'} | SenkouA: ${ichimoku[i]?.senkouA?.toFixed(2) ?? 'null'} | SenkouB: ${ichimoku[i]?.senkouB?.toFixed(2) ?? 'null'}`);
      console.log(`VWAP:      ${vwap[i]?.value !== null ? vwap[i].value?.toFixed(2) : 'null'}`);
      console.log(`Anclada1D: ${anchored1D[i]?.value !== null ? anchored1D[i].value?.toFixed(2) : 'null'}`);
    }

  } catch (error) {
    console.error("Error al validar los indicadores:", error);
  }
  console.log("\n====================================");
}

testIndicators();
