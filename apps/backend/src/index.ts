import fastify from 'fastify';
import cors from '@fastify/cors';
import marketDataRoutes from './routes/market-data';
import drawingsRoutes from './routes/drawings';
import screenerRoutes from './routes/screener';
import alertRoutes from './routes/alerts';
import workspaceRoutes from './routes/workspace';
import { AlertEngine } from './services/AlertEngine';

const server = fastify();

// Register CORS
server.register(cors, {
  origin: [
    'http://localhost:4001',
    'http://127.0.0.1:4001',
    'http://192.168.100.44:4001'
  ],
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS']
});

// Register routes
server.register(marketDataRoutes);
server.register(drawingsRoutes);
server.register(screenerRoutes);
server.register(alertRoutes);
server.register(workspaceRoutes);

server.get('/ping', async (request, reply) => {
  return 'pong\n';
});

server.listen({ port: 3001, host: '0.0.0.0' }, (err, address) => {
  if (err) {
    console.error(err);
    process.exit(1);
  }
  console.log(`Server listening at ${address}`);
  
  // Arrancar el motor de alertas (evaluación cada 1 minuto)
  AlertEngine.start(60000);
});
