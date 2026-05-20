# GEMINI.md — Reglas del Proyecto: Trading Terminal

## Identidad del proyecto

Nombre: trading-terminal
Tipo: aplicación web de análisis técnico estilo TradingView
Propósito: plataforma para swing trading y análisis multi-activo con datos reales, streaming en tiempo real, screener automático y herramientas de dibujo profesionales
Usuario objetivo: trader activo con enfoque en swing trading, estrategia Ichimoku + pullback a medias móviles

---

## Regla más importante

No construyas nada sin primero leer este archivo completo.
No generes demos vacías, mockups ni componentes falsos.
Todo lo visible debe tener función real.
Si algo no puede completarse en V1, deja una base funcional y documenta claramente qué queda en V2.

---

## Stack obligatorio

### Frontend
- Next.js con TypeScript
- Zustand para estado global
- Tailwind CSS para estilos
- Librería de charting capaz de candlesticks, overlays múltiples y paneles separados
  - Primera opción: Lightweight Charts de TradingView (open source)
  - Si no es suficiente para drawings: añadir capa propia sobre canvas
- Lucide React para iconos

### Backend
- Node.js con TypeScript (Express o Fastify)
- PostgreSQL para persistencia
- Redis para cache y colas
- Workers para screener y cálculos pesados
- WebSocket gateway centralizado para streaming

### Datos y mercado
- Acciones y ETF: Alpaca (REST + WebSocket)
- Cripto spot: Binance (WebSocket kline + REST histórico)
- Futuros cripto: Binance Futures
- Capa de abstracción obligatoria: todo proveedor debe implementar una interfaz común de MarketDataProvider
- Normalización de símbolos: el sistema interno usa formato propio (ej: BTC/USDT, AAPL, SPY), no el formato nativo del proveedor
- NO usar Yahoo Finance como fuente de tiempo real

### Infraestructura
- Docker Compose para arrancar toda la aplicación
- Variables de entorno en .env.example
- Scripts npm para arrancar frontend y backend

---

## Arquitectura de módulos obligatoria

El proyecto debe tener estos dominios completamente separados:

- **data-providers**: adaptadores por proveedor (Alpaca, Binance, futuro: otros)
- **market-data**: normalización, agregación de velas, reconciliación REST + WebSocket
- **indicators-engine**: cálculo incremental de todos los indicadores
- **drawing-engine**: persistencia y renderizado de objetos gráficos
- **screener-engine**: screener de sectores y candidatos pullback
- **alerts-engine**: motor de alertas desacoplado
- **workspace**: layouts, preferencias, watchlists
- **paper-trading**: estructura base preparada para órdenes futuras

---

## Proveedores de datos

| Mercado | Proveedor | Datos históricos | Streaming |
|---|---|---|---|
| Acciones | Alpaca | REST bars | WebSocket trades + quotes |
| ETF | Alpaca | REST bars | WebSocket trades + quotes |
| Cripto spot | Binance | REST klines | WebSocket kline stream |
| Futuros cripto | Binance Futures | REST klines | WebSocket kline stream |
| Futuros tradicionales | pendiente V2 | — | — |

---

## Layout del dashboard

Pantalla dividida en estas zonas fijas con resize entre paneles:

```
┌──────────────────────────────────────────────────────┬───┬──────────────┐
│ HEADER: símbolo | mercado | timeframe | indicadores  │   │  WATCHLIST   │
├────────┬────────────────────────┬────────────────────┤ T │              │
│  P1    │                        │                    │ O │  símbolo     │
│ MACD   │    P4: gráfico 1H      │  P5: gráfico 15m   │ O │  precio      │
│        │    Ichimoku + MAs      │                    │ L │  cambio %    │
├────────┤                        │                    │ B │  volumen     │
│  P2    │                        │                    │ A │              │
│  RSI   │                        │                    │ R │              │
├────────┴────────────────────────┴────────────────────┤   │              │
│  P3: gráfico diario                                  │   │              │
├──────────────────┬──────────────────┬────────────────┤   │              │
│  P6: sectores    │  P7: sectores    │ P8: candidatos │   │              │
│  por semana      │  por día         │ pullback        │   │              │
└──────────────────┴──────────────────┴────────────────┴───┴──────────────┘
```

---

## Indicadores obligatorios

Cada gráfico debe tener gestor de indicadores independiente con:
- EMA 8 (editable)
- EMA 21 (editable)
- SMA 50 (editable)
- SMA 200 (editable)
- EMA 8 anclada de 1D (sobre intradía)
- EMA 21 anclada de 1D (sobre intradía)
- SMA 50 anclada de 1D (sobre intradía)
- SMA 200 anclada de 1D (sobre intradía)
- Ichimoku Cloud completo (Tenkan, Kijun, Senkou A, Senkou B, Chikou)
- VWAP
- VWAP anclado
- Volumen
- RSI (panel separado)
- MACD (panel separado)

Cada indicador debe permitir: color, grosor, periodo, visibilidad, activar/desactivar

---

## Herramientas de dibujo obligatorias

Deben persistir por símbolo y timeframe, soportar creación/edición/eliminación y tener undo/redo:

- Línea de tendencia
- Rayo horizontal
- Canal paralelo
- Retroceso de Fibonacci (niveles editables)
- Posición larga (calcula stop, target y ratio R)
- Posición corta (calcula stop, target y ratio R)
- Texto
- Flecha
- VWAP anclado
- Perfil de volumen anclado

---

## Screener: candidatos pullback

Universo inicial: S&P 500
Reglas por defecto:
- precio > SMA 200
- precio < EMA 8 o precio < EMA 21 o precio < SMA 50
- mostrar distancia % a EMA 8, EMA 21, SMA 50 y SMA 200
- mostrar sector
- mostrar fuerza relativa vs SPY
- mostrar volumen relativo
- mostrar condición Ichimoku (sobre nube / bajo nube / rompiendo)
- score compuesto configurable
- tabla ordenable por score

---

## Screener: sectores

- Ranking de sectores por performance diaria
- Ranking de sectores por performance semanal
- Componentes alcistas vs bajistas por sector
- Fuerza relativa del sector
- Tabla con colores tipo heatmap

---

## Streaming en tiempo real

Reglas obligatorias:
- histórico por REST al cargar símbolo o cambiar timeframe
- stream por WebSocket para actualizar vela activa en tiempo real
- reconstrucción de velas agregadas desde ticks si el proveedor no entrega el timeframe exacto
- reconciliación entre histórico REST y stream para evitar gaps y duplicados
- heartbeat con reconexión automática
- indicador visual de estado de conexión en header
- buffer de ticks con flush por intervalo del timeframe

---

## Persistencia

Guardar en PostgreSQL:
- workspaces con nombre y layout
- watchlists con grupos y favoritos
- dibujos por símbolo y timeframe
- configuración de indicadores por panel
- preferencias del usuario
- alertas configuradas
- criterios del screener guardados
- último símbolo visto

---

## Forma de trabajar obligatoria

Antes de empezar cualquier fase:
1. resume en 3 líneas qué vas a hacer
2. ejecuta
3. al terminar lista los archivos creados o modificados
4. indica qué quedó funcional
5. indica qué queda pendiente

No empieces la siguiente fase hasta terminar la anterior.
No mezcles fases.
No escribas código sin leer ARCHITECTURE.md primero.
Siempre que dudes entre dos opciones técnicas, elige la más mantenible y documéntala.

---

## Fases del proyecto

| Fase | Nombre | Contenido |
|---|---|---|
| 1 | Arquitectura | Crear ARCHITECTURE.md con stack, módulos, decisiones y roadmap |
| 2 | Estructura base | Carpetas, package.json, tsconfig, Docker Compose, .env.example, scripts |
| 3 | Capa de datos | Adaptadores Alpaca y Binance, normalización, histórico REST, streaming WS |
| 4 | Motor de indicadores | EMA, SMA, RSI, MACD, VWAP, Ichimoku, medias ancladas 1D |
| 5 | Dashboard y gráficos | Layout, velas en vivo, watchlist, tablas de sectores |
| 6 | Drawings | Fibonacci, posición larga/corta, líneas, VWAP anclado, volumen anclado |
| 7 | Screener | Sectores líderes, candidatos pullback, conexión con gráfico principal |
| 8 | Persistencia | Workspaces, layouts, dibujos, preferencias |
| 9 | README y cierre | Documentación, instalación, comandos, limitaciones, roadmap V2 |

---

## Restricciones duras

- No usar Yahoo Finance para streaming ni velas en tiempo real
- No usar datos simulados en producción
- No componentes vacíos sin función real
- No avanzar de fase sin completar la anterior
- No hardcodear API keys nunca
- No usar localStorage para estado crítico del negocio
- No mezclar lógica de UI con lógica de dominio

---

## Variables de entorno requeridas

El proyecto debe tener `.env.example` con al menos:

```
# Alpaca
ALPACA_API_KEY=
ALPACA_API_SECRET=
ALPACA_BASE_URL=https://paper-api.alpaca.markets

# Binance
BINANCE_API_KEY=
BINANCE_API_SECRET=
BINANCE_WS_BASE=wss://stream.binance.com:9443

# Base de datos
DATABASE_URL=postgresql://user:password@localhost:5432/trading_terminal

# Redis
REDIS_URL=redis://localhost:6379

# App
PORT=3001
NEXT_PUBLIC_API_URL=http://localhost:3001
```

---

## V1 vs V2

### V1 obligatorio
- Dashboard funcional con 5 paneles de gráficos en vivo
- Watchlist real
- Indicadores técnicos completos
- Drawings básicos persistentes
- Screener de sectores y pullback
- Streaming WebSocket real

### V2 planificado
- Anchored Volume Profile completo
- Futuros tradicionales
- Paper trading
- Alertas avanzadas
- Backtesting básico
- Mobile responsive
- Multi-usuario

---

## Fin del archivo

Cuando hayas leído este archivo completo, responde:
"GEMINI.md leído. Listo para crear ARCHITECTURE.md."
No hagas nada más hasta recibir confirmación.
