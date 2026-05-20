import { FastifyInstance } from 'fastify';
import { PrismaService } from '../services/PrismaService';

export default async function alertRoutes(fastify: FastifyInstance) {
  const prisma = PrismaService.getClient();

  // POST /api/alerts - Create alert
  fastify.post('/api/alerts', async (request, reply) => {
    try {
      const body = request.body as any;
      const { symbol, market, timeframe, dailyBias, setup1h, minScore, minRs, cooldownMin } = body;

      if (!market) {
        return reply.status(400).send({ success: false, error: 'Market field is required.' });
      }

      const alert = await prisma.alert.create({
        data: {
          symbol: symbol || null,
          market,
          timeframe: timeframe || '1d',
          dailyBias: dailyBias || null,
          setup1h: setup1h || null,
          minScore: minScore !== undefined ? parseInt(minScore) : 0,
          minRs: minRs !== undefined ? parseFloat(minRs) : -100,
          cooldownMin: cooldownMin !== undefined ? parseInt(cooldownMin) : 60,
          state: 'IDLE',
          isActive: true
        }
      });

      return { success: true, data: alert };
    } catch (error: any) {
      fastify.log.error(error);
      return reply.status(500).send({ success: false, error: error.message });
    }
  });

  // GET /api/alerts - List all alerts
  fastify.get('/api/alerts', async (request, reply) => {
    try {
      const alerts = await prisma.alert.findMany({
        orderBy: { created_at: 'desc' }
      });
      return { success: true, data: alerts };
    } catch (error: any) {
      fastify.log.error(error);
      return reply.status(500).send({ success: false, error: error.message });
    }
  });

  // DELETE /api/alerts/:id - Delete an alert
  fastify.delete('/api/alerts/:id', async (request, reply) => {
    try {
      const { id } = request.params as { id: string };
      await prisma.alert.delete({
        where: { id: parseInt(id) }
      });
      return { success: true };
    } catch (error: any) {
      fastify.log.error(error);
      return reply.status(500).send({ success: false, error: error.message });
    }
  });

  // GET /api/alerts/events - List active trigger events
  fastify.get('/api/alerts/events', async (request, reply) => {
    try {
      const events = await prisma.alertEvent.findMany({
        orderBy: { triggeredAt: 'desc' },
        take: 30
      });
      return { success: true, data: events };
    } catch (error: any) {
      fastify.log.error(error);
      return reply.status(500).send({ success: false, error: error.message });
    }
  });

  // PUT /api/alerts/events/read - Mark events as read
  fastify.put('/api/alerts/events/read', async (request, reply) => {
    try {
      const body = request.body as any;
      const { eventIds } = body;

      if (eventIds && Array.isArray(eventIds)) {
        await prisma.alertEvent.updateMany({
          where: { id: { in: eventIds.map((id: any) => parseInt(id)) } },
          data: { isRead: true }
        });
      } else {
        // Mark all as read
        await prisma.alertEvent.updateMany({
          where: { isRead: false },
          data: { isRead: true }
        });
      }

      return { success: true };
    } catch (error: any) {
      fastify.log.error(error);
      return reply.status(500).send({ success: false, error: error.message });
    }
  });
}
