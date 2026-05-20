import { FastifyInstance } from 'fastify';
import { PrismaService } from '../services/PrismaService';

export default async function workspaceRoutes(fastify: FastifyInstance) {
  const prisma = PrismaService.getClient();

  // Asegurar que exista el Workspace y la Watchlist por defecto (ID: 1)
  const ensureDefaultSession = async () => {
    try {
      const defaultWorkspace = await prisma.workspace.findUnique({ where: { id: 1 } });
      if (!defaultWorkspace) {
        await prisma.workspace.create({
          data: {
            id: 1,
            name: 'Default Workspace',
            layout_json: JSON.stringify({
              activeSymbol: 'BTC/USDT',
              activeMarket: 'crypto',
              panels: {
                P4: '1h',
                P5: '15m',
                P3: '1d'
              }
            })
          }
        });
        console.log('[WorkspaceService] Default workspace seeded successfully.');
      }

      const defaultWatchlist = await prisma.watchlist.findUnique({ where: { id: 1 } });
      if (!defaultWatchlist) {
        await prisma.watchlist.create({
          data: {
            id: 1,
            name: 'Default Watchlist',
            symbols_json: JSON.stringify([
              { symbol: 'BTC/USDT', market: 'crypto', price: '64,250.00', change: '+1.54%', volume: '1.2B' },
              { symbol: 'ETH/USDT', market: 'crypto', price: '3,120.00', change: '+2.10%', volume: '650M' },
              { symbol: 'SOL/USDT', market: 'crypto', price: '145.50', change: '-0.85%', volume: '320M' },
              { symbol: 'AAPL', market: 'stocks', price: '189.84', change: '+0.45%', volume: '52M' },
              { symbol: 'SPY', market: 'stocks', price: '520.12', change: '+0.12%', volume: '78M' }
            ])
          }
        });
        console.log('[WorkspaceService] Default watchlist seeded successfully.');
      }
    } catch (err) {
      console.error('[WorkspaceService] Error seeding default session data:', err);
    }
  };

  // Inicializar sembrado al registrar ruta
  await ensureDefaultSession();

  // GET /api/workspace - Retrieve default workspace config
  fastify.get('/api/workspace', async (request, reply) => {
    try {
      const workspace = await prisma.workspace.findUnique({ where: { id: 1 } });
      if (!workspace) {
        return reply.status(404).send({ success: false, error: 'Default workspace not found.' });
      }
      return { success: true, data: JSON.parse(workspace.layout_json) };
    } catch (err: any) {
      fastify.log.error(err);
      return reply.status(500).send({ success: false, error: err.message });
    }
  });

  // PUT /api/workspace - Update default workspace config
  fastify.put('/api/workspace', async (request, reply) => {
    try {
      const body = request.body as any;
      if (!body) {
        return reply.status(400).send({ success: false, error: 'Empty payload body.' });
      }

      const updated = await prisma.workspace.update({
        where: { id: 1 },
        data: {
          layout_json: JSON.stringify(body)
        }
      });

      return { success: true, data: JSON.parse(updated.layout_json) };
    } catch (err: any) {
      fastify.log.error(err);
      return reply.status(500).send({ success: false, error: err.message });
    }
  });

  // GET /api/watchlist - Retrieve user's watchlist symbols
  fastify.get('/api/watchlist', async (request, reply) => {
    try {
      const watchlist = await prisma.watchlist.findUnique({ where: { id: 1 } });
      if (!watchlist) {
        return reply.status(404).send({ success: false, error: 'Default watchlist not found.' });
      }
      return { success: true, data: JSON.parse(watchlist.symbols_json) };
    } catch (err: any) {
      fastify.log.error(err);
      return reply.status(500).send({ success: false, error: err.message });
    }
  });

  // PUT /api/watchlist - Update user's watchlist symbols
  fastify.put('/api/watchlist', async (request, reply) => {
    try {
      const body = request.body as any;
      if (!body || !Array.isArray(body)) {
        return reply.status(400).send({ success: false, error: 'Payload must be an array of WatchlistItem.' });
      }

      const updated = await prisma.watchlist.update({
        where: { id: 1 },
        data: {
          symbols_json: JSON.stringify(body)
        }
      });

      return { success: true, data: JSON.parse(updated.symbols_json) };
    } catch (err: any) {
      fastify.log.error(err);
      return reply.status(500).send({ success: false, error: err.message });
    }
  });
}
