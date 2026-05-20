import { MarketDataService } from './services/MarketDataService';

async function validate() {
  const service = new MarketDataService();
  const to = new Date();
  const from = new Date(to.getTime() - 24 * 60 * 60 * 1000); // Últimas 24 horas
  
  console.log("=== INICIANDO VALIDACIÓN HISTÓRICA ===");
  console.log(`Solicitando Binance: BTC/USDT (internamente normalizado a BTCUSDT), 1 hora...`);
  
  try {
    const klines = await service.getHistorical('BTC/USDT', 'crypto', '1h', from, to);
    console.log(`[Éxito] Recibidas ${klines.length} velas históricas.`);
    if (klines.length > 0) {
      console.log("Muestra de primera vela normalizada:", klines[0]);
    }
  } catch (error) {
    console.error("[Error] Falló la obtención de Binance:", error);
  }
  console.log("======================================");
}

validate();
