import { create } from 'zustand';

export interface WatchlistItem {
  symbol: string;
  market: 'stocks' | 'crypto';
  price: string;
  change: string;
  volume: string;
}

interface MarketState {
  activeSymbol: string;
  activeMarket: 'stocks' | 'crypto';
  watchlist: WatchlistItem[];
  panels: Record<string, string>; // layout panel timeframes
  setActiveSymbol: (symbol: string, market: 'stocks' | 'crypto') => void;
  setPanelTimeframe: (panelKey: string, timeframe: string) => void;
  addToWatchlist: (item: WatchlistItem) => void;
  removeFromWatchlist: (symbol: string) => void;
  updateWatchlistPrices: (prices: Record<string, { price: string; change: string; volume: string }>) => void;
  loadWorkspace: () => Promise<void>;
}

const getApiUrl = () => process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

export const useMarketStore = create<MarketState>((set, get) => ({
  activeSymbol: 'BTC/USDT',
  activeMarket: 'crypto',
  watchlist: [],
  panels: {
    P4: '1h',
    P5: '15m',
    P3: '1d'
  },

  setActiveSymbol: async (symbol, market) => {
    set({ activeSymbol: symbol, activeMarket: market });
    
    // Sincronizar estado en el backend
    try {
      await fetch(`${getApiUrl()}/api/workspace`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          activeSymbol: symbol,
          activeMarket: market,
          panels: get().panels
        })
      });
    } catch (err) {
      console.error('Failed to sync active symbol to backend', err);
    }
  },

  setPanelTimeframe: async (panelKey, timeframe) => {
    const updatedPanels = { ...get().panels, [panelKey]: timeframe };
    set({ panels: updatedPanels });

    // Sincronizar estado en el backend
    try {
      await fetch(`${getApiUrl()}/api/workspace`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          activeSymbol: get().activeSymbol,
          activeMarket: get().activeMarket,
          panels: updatedPanels
        })
      });
    } catch (err) {
      console.error('Failed to sync layout panel timeframe to backend', err);
    }
  },

  addToWatchlist: async (item) => {
    const updatedList = [...get().watchlist];
    if (!updatedList.some(i => i.symbol === item.symbol)) {
      updatedList.push(item);
    }
    set({ watchlist: updatedList });

    // Sincronizar watchlist
    try {
      await fetch(`${getApiUrl()}/api/watchlist`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updatedList)
      });
    } catch (err) {
      console.error('Failed to sync watchlist addition to backend', err);
    }
  },

  removeFromWatchlist: async (symbol) => {
    const updatedList = get().watchlist.filter(item => item.symbol !== symbol);
    set({ watchlist: updatedList });

    // Sincronizar watchlist
    try {
      await fetch(`${getApiUrl()}/api/watchlist`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updatedList)
      });
    } catch (err) {
      console.error('Failed to sync watchlist removal to backend', err);
    }
  },

  updateWatchlistPrices: (prices) => set((state) => ({
    watchlist: state.watchlist.map(item => {
      const cleanKey = item.symbol.replace('/', '');
      const real = prices[cleanKey];
      if (real) {
        return {
          ...item,
          price: real.price,
          change: real.change,
          volume: real.volume
        };
      }
      return item;
    })
  })),

  loadWorkspace: async () => {
    try {
      // 1. Cargar configuración de Workspace
      const workspaceRes = await fetch(`${getApiUrl()}/api/workspace`);
      if (workspaceRes.ok) {
        const workspaceData = await workspaceRes.json();
        if (workspaceData.success && workspaceData.data) {
          const { activeSymbol, activeMarket, panels } = workspaceData.data;
          set({ 
            activeSymbol: activeSymbol || 'BTC/USDT', 
            activeMarket: activeMarket || 'crypto',
            panels: panels || { P4: '1h', P5: '15m', P3: '1d' }
          });
        }
      }

      // 2. Cargar Watchlist
      const watchlistRes = await fetch(`${getApiUrl()}/api/watchlist`);
      if (watchlistRes.ok) {
        const watchlistData = await watchlistRes.json();
        if (watchlistData.success && watchlistData.data) {
          set({ watchlist: watchlistData.data });
        }
      }
    } catch (err) {
      console.error('Error loading session workspace from backend:', err);
    }
  }
}));
