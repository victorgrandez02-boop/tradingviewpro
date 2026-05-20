import { PrismaService } from './PrismaService';
import { getScreenerDataset } from '../routes/screener';

export class AlertEngine {
  private static intervalId: NodeJS.Timeout | null = null;
  private static isRunning = false;

  public static start(intervalMs = 60000) {
    if (this.intervalId) {
      clearInterval(this.intervalId);
    }

    console.log(`[AlertEngine] Starting background alerts evaluation every ${intervalMs / 1000}s`);
    
    // Ejecutar evaluación inmediata en el arranque
    this.evaluate();

    this.intervalId = setInterval(() => {
      this.evaluate();
    }, intervalMs);
  }

  public static stop() {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
      console.log(`[AlertEngine] Background alerts evaluation stopped`);
    }
  }

  private static async evaluate() {
    if (this.isRunning) return;
    this.isRunning = true;

    const prisma = PrismaService.getClient();

    try {
      // 1. Obtener alertas activas
      const activeAlerts = await prisma.alert.findMany({
        where: { isActive: true }
      });

      if (activeAlerts.length === 0) {
        this.isRunning = false;
        return;
      }

      // 2. Cargar los últimos datasets del screener (Crypto y Stocks)
      let cryptoDataset: any[] = [];
      let stocksDataset: any[] = [];

      try {
        cryptoDataset = await getScreenerDataset('crypto');
      } catch (err) {
        console.error('[AlertEngine] Failed to fetch crypto screener dataset:', err);
      }

      try {
        stocksDataset = await getScreenerDataset('stocks');
      } catch (err) {
        console.error('[AlertEngine] Failed to fetch stocks screener dataset:', err);
      }

      const fullDataset = [...cryptoDataset, ...stocksDataset];

      // 3. Evaluar cada alerta contra el dataset
      for (const alert of activeAlerts) {
        // En V1, ignoramos los datos fallback sintéticos por honestidad y consistencia
        const candidateItems = fullDataset.filter(item => {
          // Filtrar por mercado
          if (item.market !== alert.market) return false;
          // Filtrar por tipo de datos (solo REALES por defecto)
          if (item.dataType !== 'real') return false;
          // Filtrar por símbolo opcional
          if (alert.symbol && item.symbol !== alert.symbol) return false;
          // Filtrar por Sesgo Diario opcional
          if (alert.dailyBias && item.dailyBias !== alert.dailyBias) return false;
          // Filtrar por Setup 1H opcional
          if (alert.setup1h && item.setup1h !== alert.setup1h) return false;
          // Filtrar por Score Mínimo
          if (item.scoreTotal < alert.minScore) return false;
          // Filtrar por RS Mínima
          if (item.rs < alert.minRs) return false;

          return true;
        });

        // Manejar el cooldown/debounce para evitar spam
        const now = new Date();
        const lastTriggered = alert.lastTriggered ? new Date(alert.lastTriggered) : null;
        const cooldownMs = alert.cooldownMin * 60 * 1000;
        const isInCooldown = lastTriggered && (now.getTime() - lastTriggered.getTime() < cooldownMs);

        if (candidateItems.length > 0) {
          // Hay activos que cumplen las condiciones de alerta
          if (!isInCooldown) {
            // No está en cooldown: Disparamos las alertas para todos los candidatos
            for (const item of candidateItems) {
              const msg = `${item.symbol} (${item.market === 'crypto' ? 'Cripto' : 'Acción'}) activó alerta. Setup: ${item.setup1h}. Score: ${item.scoreTotal}. RS: ${item.rs.toFixed(1)}`;
              
              // Crear el evento de alerta
              await prisma.alertEvent.create({
                data: {
                  alertId: alert.id,
                  symbol: item.symbol,
                  price: item.price,
                  message: msg,
                  isRead: false
                }
              });

              console.log(`[AlertEngine] TRIGGERED: ${msg}`);
            }

            // Actualizar el estado de la alerta a TRIGGERED y fijar fecha de último disparo
            await prisma.alert.update({
              where: { id: alert.id },
              data: {
                state: 'TRIGGERED',
                lastTriggered: now
              }
            });
          } else {
            // Está en cooldown: Mantener estado en TRIGGERED o actualizar si no estaba marcado
            if (alert.state !== 'TRIGGERED') {
              await prisma.alert.update({
                where: { id: alert.id },
                data: { state: 'TRIGGERED' }
              });
            }
          }
        } else {
          // Ningún activo cumple las condiciones de la alerta en esta iteración
          if (alert.state !== 'IDLE' && !isInCooldown) {
            // Si estaba en TRIGGERED/COOLDOWN pero el cooldown ya expiró y las condiciones ya no se cumplen, vuelve a IDLE
            await prisma.alert.update({
              where: { id: alert.id },
              data: { state: 'IDLE' }
            });
          }
        }
      }
    } catch (error) {
      console.error('[AlertEngine] Error evaluating alerts:', error);
    } finally {
      this.isRunning = false;
    }
  }
}
