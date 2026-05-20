# ARCHITECTURE.md — trading-terminal

## Objetivo

Construir una plataforma web de análisis técnico multi-activo estilo TradingView para swing trading, con datos reales, streaming en tiempo real, múltiples paneles de gráficos, screener automático, ranking de sectores y herramientas avanzadas de dibujo.

---

## Alcance de V1

La versión V1 debe incluir:

- Dashboard funcional con layout multi-panel
- Gráficos de velas en vivo para acciones, ETF y cripto
- Proveedores reales de datos
- Watchlist funcional
- Indicadores técnicos principales
- Screener de sectores líderes
- Screener de candidatos pullback
- Persistencia de layouts, indicadores y watchlists
- Herramientas básicas y medias de dibujo persistentes

Queda fuera de V1 si complica la estabilidad inicial:
- paper trading completo
- futuros tradicionales
- perfil de volumen anclado con nivel institucional completo
- backtesting profundo
- multiusuario avanzado

---

## Decisiones técnicas principales

### Frontend
- Next.js con TypeScript
- Zustand para estado global
- Tailwind CSS para UI
- React Query o TanStack Query para fetch/cache de datos de API
- Lightweight Charts como base principal de candlesticks
- Capa propia de drawings sobre canvas o SVG cuando Lightweight Charts no cubra la funcionalidad

### Backend
- Node.js + TypeScript
- Fastify o Express
- WebSocket server dedicado para distribución de datos al frontend
- PostgreSQL para persistencia
- Redis para cache, pub/sub y colas livianas

### Datos
- Alpaca para acciones y ETF
- Binance para cripto spot
- Binance Futures para futuros cripto
- Capa de normalización de símbolos interna
- Agregación propia de velas para timeframes compuestos

---

## Razón de elección de proveedores

### Alpaca
Se elige para acciones y ETF por:
- API moderna y clara
- soporte para datos de mercado
- WebSocket documentado
- buena integración para apps programáticas

### Binance
Se elige para cripto por:
- WebSocket robusto para klines
- amplitud de mercado cripto
- soporte de spot y futuros cripto
- latencia práctica adecuada para visualización en tiempo real

### No Yahoo Finance
No se usará como fuente central de tiempo real porque no es la mejor opción para reconstrucción de velas, streaming estable y arquitectura app-first.

---

## Arquitectura por dominios

### 1. data-providers
Responsabilidad:
- Implementar adaptadores por proveedor
- Exponer una interfaz común para histórico y streaming

Contratos esperados:
- getHistoricalBars(symbol, timeframe, from, to)
- subscribeBars(symbol, timeframe)
- unsubscribeBars(symbol, timeframe)
- searchSymbols(query)

Implementaciones iniciales:
- AlpacaProvider
- BinanceProvider
- BinanceFuturesProvider

---

### 2. market-data
Responsabilidad:
- Normalizar símbolos
- Traducir formatos de proveedor al formato interno
- Agregar ticks/klines a velas por timeframe
- Reconciliar histórico con streaming
- Detectar duplicados, gaps y resync

Formato interno Candle:
- symbol
- market
- timeframe
- time
- open
- high
- low
- close
- volume

---

### 3. indicators-engine
Responsabilidad:
- Cálculo incremental y batch de indicadores
- Mantener consistencia entre timeframes
- Soportar overlays y osciladores

Indicadores obligatorios V1:
- EMA
- SMA
- RSI
- MACD
- VWAP
- Ichimoku
- Medias móviles ancladas de 1D

---

### 4. drawing-engine
Responsabilidad:
- Crear, editar, mover, eliminar y persistir objetos gráficos
- Asociar drawings a símbolo + timeframe + workspace
- Renderizar objetos sobre capa superior del gráfico

Objetos V1:
- línea de tendencia
- rayo horizontal
- flecha
- texto
- canal paralelo
- Fibonacci
- posición larga
- posición corta
- anchored VWAP

Objeto V2:
- anchored volume profile avanzado

---

### 5. screener-engine
Responsabilidad:
- Ranking de sectores
- Candidatos pullback
- Reglas configurables
- Score compuesto

Inputs:
- universo S&P 500
- OHLCV diario e intradía
- sector por símbolo
- benchmark SPY

---

### 6. alerts-engine
Responsabilidad:
- Reglas de alertas por precio e indicador
- Evaluación periódica
- Preparación para notificaciones futuras

---

### 7. workspace
Responsabilidad:
- Layouts
- Watchlists
- Configuración de paneles
- Configuración de indicadores
- Persistencia de preferencias

---

### 8. paper-trading
Responsabilidad:
- Base preparada para simulación de órdenes en V2
- No implementar ejecución completa en V1

---

## Arquitectura de despliegue

Servicios iniciales en Docker Compose:
- frontend
- backend
- postgres
- redis

Opcional posterior:
- worker
- websocket gateway separado

---

## Flujo de datos

1. Usuario selecciona símbolo en la watchlist
2. Frontend pide histórico al backend
3. Backend consulta proveedor correcto según mercado
4. Backend normaliza la respuesta
5. Frontend dibuja velas históricas
6. Backend abre o reutiliza suscripción WebSocket del proveedor
7. Nuevos ticks/klines llegan al backend
8. Backend actualiza vela activa o crea nueva vela
9. Backend emite actualización al frontend
10. Frontend recalcula indicadores incrementales y actualiza gráficos

---

## Sincronización de timeframes

El sistema debe soportar:
- 5m
- 15m
- 30m
- 1h
- 4h
- 1D
- 1W

Regla:
- si el proveedor no da exactamente el timeframe, construirlo por agregación
- mantener consistencia temporal por zona horaria definida
- evitar drift entre velas históricas y vela viva

---

## Diseño de layout inicial

Distribución objetivo:
- P1: MACD o controles rápidos
- P2: RSI
- P3: gráfico diario
- P4: gráfico principal 1H con Ichimoku + medias
- P5: gráfico 15m
- P6: sectores líderes por semana
- P7: sectores líderes por día
- P8: candidatos pullback
- toolbar vertical para drawings
- watchlist derecha fija

Características UX:
- dark mode premium
- paneles redimensionables
- tablas con sorting y filtros
- header con estado de conexión
- feedback visual en loading/error

---

## Modelo de persistencia inicial

### Tabla users
Puede ser mínima en V1 o incluso omitirse si es single-user local.

### Tabla workspaces
- id
- name
- layout_json
- created_at
- updated_at

### Tabla watchlists
- id
- name
- symbols_json
- created_at
- updated_at

### Tabla drawings
- id
- workspace_id
- symbol
- timeframe
- type
- payload_json
- created_at
- updated_at

### Tabla panel_indicator_configs
- id
- workspace_id
- panel_id
- symbol
- timeframe
- indicator_type
- config_json

### Tabla screener_presets
- id
- name
- filter_json
- created_at
- updated_at

---

## Riesgos técnicos

1. Lightweight Charts no cubre todo el set de drawings avanzados
Mitigación:
- capa propia de dibujo

2. Anchored Volume Profile puede ser costoso y complejo en V1
Mitigación:
- dejar arquitectura lista y versión parcial o V2 documentada

3. Diferencias de símbolo entre proveedores
Mitigación:
- symbol registry interno

4. Reconstrucción de velas inconsistente si el stream cae
Mitigación:
- resync periódico con REST

5. Complejidad excesiva del primer release
Mitigación:
- respetar V1 y mover extras a roadmap

---

## Roadmap por fases

### Fase 1
- validar arquitectura
- documentar proveedores
- definir estructura del repo

### Fase 2
- bootstrap de frontend y backend
- Docker Compose
- variables de entorno

### Fase 3
- data providers y market-data layer
- histórico + streaming

### Fase 4
- indicators-engine

### Fase 5
- dashboard, charts, watchlist

### Fase 6
- drawings persistentes

### Fase 7
- screener y sectores

### Fase 8
- persistencia de workspace

### Fase 9
- documentación final y hardening

---

## Criterios de aceptación de V1

La V1 se considera exitosa si:
- la app corre localmente por Docker Compose o scripts claros
- acciones/ETF y cripto cargan histórico real
- el precio se actualiza en tiempo real en al menos los paneles principales
- indicadores obligatorios funcionan
- el dashboard respeta el layout objetivo
- watchlist, sectores y candidatos pullback son funcionales
- los drawings básicos se guardan y recuperan
- la documentación permite continuar el proyecto sin ambigüedad

---

## Próximo paso

Después de aprobar este archivo, crear:
- estructura base del monorepo o repositorio dividido
- frontend app
- backend app
- docker-compose.yml
- .env.example
- README inicial

