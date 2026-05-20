# Trading Terminal - V1 Professional Technical Analysis Platform

Trading Terminal is a high-performance web application designed for active swing traders. It features real-time market feeds, multi-panel charting, indicators calculation, drawing tools persistence, a multi-timeframe screener (pullbacks & sectors), and a backend-backed alert evaluation daemon.

---

## 🛠️ Stack Tecnológico

### Frontend
* **Next.js & TypeScript**: Estructura de la aplicación web y ruteo dinámico.
* **Zustand**: Gestión del estado global reactivo (watchlist, símbolo activo, layouts y drawings).
* **Lightweight Charts (TradingView)**: Renderizador central de velas y overlays.
* **HTML5 Canvas Layer**: Capa superpuesta personalizada para el motor de dibujos reactivo.
* **Tailwind CSS & Lucide Icons**: UI premium oscura con microanimaciones.

### Backend
* **Node.js (Fastify)**: API REST y WebSocket server veloz y robusto.
* **Prisma & PostgreSQL**: Persistencia de workspaces, layouts, favoritos y drawings.
* **Redis**: Cola de eventos y caché para screener y daemon de alertas.
* **Alert Engine**: Daemón en segundo plano que evalúa reglas de trading en tiempo real.

---

## 📂 Estructura del Monorepo

```
trading-terminal/
├── apps/
│   ├── backend/                # Fastify REST Server & Alert Daemon Engine
│   └── frontend/               # Next.js Application & Trading UI
├── packages/
│   ├── indicators/             # Pure TS indicators logic (EMA, SMA, RSI, Ichimoku, VWAP)
│   └── shared/                 # Common interfaces, models & TS types
├── docker-compose.yml          # Setup for PostgreSQL & Redis
├── .env.example                # Blueprint for configuration keys
└── README.md                   # This document
```

---

## 🏗️ Arquitectura por Módulos

### 1. Data Providers & Market Data
* Adaptadores normalizados para **Binance** (cripto spot/futuros) y **Alpaca** (acciones y ETFs).
* Traducen formatos crudos a una estructura común `Candle`.
* Reconcilian el histórico REST al cargar un gráfico con las actualizaciones WebSocket subsiguientes para evitar huecos en la data.

### 2. Indicators Engine
* Cálculos matemáticos puros modulares ubicados en `@trading/indicators`.
* Soportan: EMA (8, 21), SMA (50, 200), Ichimoku completo, VWAP intradía, y medias ancladas de 1D cargadas en gráficos intradía.
* Osciladores en paneles separados: RSI y MACD.

### 3. Drawing Engine
* Permite crear, modificar mediante controladores (handles), arrastrar y borrar dibujos geométricos sobre el canvas.
* **Herramientas de dibujo persistentes**: Trendline, Horizontal Ray, Parallel Channel, Fibonacci, Long/Short Position, Text, Anchored VWAP, Anchored Volume Profile V1 con POC (Point of Control).

### 4. Screener Engine
* **Contexto diario**: Filtra el S&P 500 y activos cripto según su RS (Fuerza Relativa vs SPY o BTC), precio vs SMAs, y posición respecto a la nube Ichimoku diaria.
* **Setup 1H**: Detecta rupturas de nube y pullbacks a las EMAs 8 o 21 en timeframe de una hora.
* Calcula un score compuesto (`score_total`) ordenando los mejores candidatos pullback operativos.

### 5. Alert Engine
* Servicio daemon en backend que corre en bucle continuo (60s).
* Modelo con máquina de estados para evitar duplicidad de eventos repetidos:
  * `idle` (Alerta creada lista para evaluación)
  * `triggered` (Condición cumplida, evento creado y notificación disparada)
  * `cooldown` (Silenciado temporal para no repetir notificaciones idénticas)

---

## 🚀 Instalación y Despliegue Local

### 1. Requisitos Previos
* Node.js v18 o superior
* Docker & Docker Compose

### 2. Configurar Variables de Entorno
Copia el archivo de ejemplo en la raíz y rellena tus API Keys correspondientes:
```bash
cp .env.example .env
```
Campos necesarios:
* `ALPACA_API_KEY` y `ALPACA_API_SECRET` (para datos reales de acciones y ETF).
* `DATABASE_URL` (conexión de PostgreSQL, por defecto: `postgresql://user:password@localhost:5432/trading_terminal`).
* `REDIS_URL` (por defecto: `redis://localhost:6379`).

### 3. Arrancar Base de Datos y Redis
Lanza el docker compose en segundo plano:
```bash
docker compose up -d
```

### 4. Instalar Dependencias
Instala los paquetes en todo el monorepo mediante npm workspaces:
```bash
npm install
```

### 5. Inicializar Migraciones
Ejecuta la inicialización del esquema de base de datos de Prisma:
```bash
npm run prisma:migrate
```

### 6. Ejecutar en Modo Desarrollo
Arranca backend y frontend en caliente:
```bash
npm run dev
```
* Backend corriendo en: `http://localhost:3001`
* Frontend corriendo en: `http://localhost:3000`

---

## 💡 Guía de Uso del Dashboard

1. **Watchlist**: El panel derecho permite monitorear precios en tiempo real. Añade un símbolo escribiendo su nombre en la barra de búsqueda superior del panel. Haz clic en un símbolo para cargar instantáneamente su gráfico y dibujos.
2. **Screener**: En la barra inferior del dashboard, usa las pestañas de Sectores e Heatmap para ver la fuerza de mercado, o la pestaña de **Candidatos Pullback** para ver la clasificación ordenada por setup e Ichimoku. Haz clic en una fila para cambiar de símbolo.
3. **Dibujar sobre el Canvas**: Utiliza la barra de herramientas de dibujo en el lateral izquierdo. Haz un clic en la herramienta y luego dibuja en el canvas. Para dibujos anclados (VWAP / Volume Profile), haz un clic en el gráfico para definir la barra temporal de inicio.
4. **Crear Alertas**: Haz clic en el icono de campana del header, define la condición (símbolo, indicador, setup o score) y presiona Guardar. Si la condición se cumple en el backend, la campana mostrará una notificación visual en tiempo real.

---

## 📈 Roadmap V2
* **Anchored Volume Profile Institucional**: Cálculo de Value Area (VAH/VAL) y distribución avanzada de volumen por ticks.
* **Paper Trading**: Motor simulado de ejecución de órdenes de mercado y límites con libro de órdenes.
* **Multi-usuario y colaboración**: Compartir workspaces mediante enlaces únicos públicos.
