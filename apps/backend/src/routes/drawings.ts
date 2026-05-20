import { FastifyInstance } from 'fastify';
import { PrismaService } from '../services/PrismaService';
import { Market, Timeframe } from '@trading/shared';

export default async function drawingsRoutes(fastify: FastifyInstance) {
  const prisma = PrismaService.getClient();

  // List drawings
  fastify.get('/api/drawings', async (request, reply) => {
    const query = request.query as any;
    const workspaceId = query.workspace_id ? parseInt(query.workspace_id, 10) : 1;
    const symbol = query.symbol;
    const timeframe = query.timeframe;
    const market = query.market as Market;

    if (!symbol || !timeframe) {
      return reply.status(400).send({ success: false, error: 'Missing required parameters: symbol, timeframe' });
    }

    try {
      const drawings = await prisma.drawing.findMany({
        where: {
          workspace_id: workspaceId,
          symbol,
          timeframe,
          ...(market ? { market } : {}),
        },
      });

      // Parse JSON payload before returning
      const formattedDrawings = drawings.map(d => ({
        id: d.id,
        workspace_id: d.workspace_id,
        symbol: d.symbol,
        market: d.market as Market,
        timeframe: d.timeframe,
        type: d.type,
        payload: JSON.parse(d.payload_json),
        created_at: d.created_at,
        updated_at: d.updated_at,
      }));

      return { success: true, data: formattedDrawings };
    } catch (err: any) {
      fastify.log.error(err);
      return reply.status(500).send({ success: false, error: err.message });
    }
  });

  // Save new drawing
  fastify.post('/api/drawings', async (request, reply) => {
    const body = request.body as any;
    const workspaceId = body.workspace_id ? parseInt(body.workspace_id, 10) : 1;
    const symbol = body.symbol;
    const market = body.market;
    const timeframe = body.timeframe;
    const type = body.type;
    const payload = body.payload;

    if (!symbol || !market || !timeframe || !type || !payload) {
      return reply.status(400).send({ success: false, error: 'Missing required body fields: symbol, market, timeframe, type, payload' });
    }

    try {
      const newDrawing = await prisma.drawing.create({
        data: {
          workspace_id: workspaceId,
          symbol,
          market,
          timeframe,
          type,
          payload_json: JSON.stringify(payload),
        },
      });

      return {
        success: true,
        data: {
          id: newDrawing.id,
          workspace_id: newDrawing.workspace_id,
          symbol: newDrawing.symbol,
          market: newDrawing.market as Market,
          timeframe: newDrawing.timeframe,
          type: newDrawing.type,
          payload: payload,
          created_at: newDrawing.created_at,
          updated_at: newDrawing.updated_at,
        },
      };
    } catch (err: any) {
      fastify.log.error(err);
      return reply.status(500).send({ success: false, error: err.message });
    }
  });

  // Update existing drawing payload
  fastify.put('/api/drawings/:id', async (request, reply) => {
    const params = request.params as any;
    const id = parseInt(params.id, 10);
    const body = request.body as any;
    const payload = body.payload;

    if (isNaN(id) || !payload) {
      return reply.status(400).send({ success: false, error: 'Invalid id or missing payload body field' });
    }

    try {
      const updatedDrawing = await prisma.drawing.update({
        where: { id },
        data: {
          payload_json: JSON.stringify(payload),
        },
      });

      return {
        success: true,
        data: {
          id: updatedDrawing.id,
          workspace_id: updatedDrawing.workspace_id,
          symbol: updatedDrawing.symbol,
          market: updatedDrawing.market as Market,
          timeframe: updatedDrawing.timeframe,
          type: updatedDrawing.type,
          payload: payload,
          created_at: updatedDrawing.created_at,
          updated_at: updatedDrawing.updated_at,
        },
      };
    } catch (err: any) {
      fastify.log.error(err);
      return reply.status(500).send({ success: false, error: err.message });
    }
  });

  // Delete drawing
  fastify.delete('/api/drawings/:id', async (request, reply) => {
    const params = request.params as any;
    const id = parseInt(params.id, 10);

    if (isNaN(id)) {
      return reply.status(400).send({ success: false, error: 'Invalid ID' });
    }

    try {
      await prisma.drawing.delete({
        where: { id },
      });

      return { success: true };
    } catch (err: any) {
      fastify.log.error(err);
      return reply.status(500).send({ success: false, error: err.message });
    }
  });
}
