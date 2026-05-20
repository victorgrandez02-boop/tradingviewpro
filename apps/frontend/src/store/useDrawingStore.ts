import { create } from 'zustand';
import { Drawing, DrawingType, DrawingPayload, Market } from '@trading/shared';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

interface UndoRedoCommand {
  type: 'create' | 'update' | 'delete';
  drawingId: number;
  // stored data for restoring
  drawingData?: {
    type: DrawingType;
    payload: DrawingPayload;
  };
  payload?: DrawingPayload;
}

interface DrawingState {
  activeTool: DrawingType | null;
  selectedDrawingId: number | null;
  drawingsByPane: Record<string, Drawing[]>;
  loading: boolean;
  error: string | null;
  lastModifiedPaneKey: string | null;

  // Stacks for undo/redo per pane key: `${symbol}:${timeframe}`
  undoStacks: Record<string, UndoRedoCommand[]>;
  redoStacks: Record<string, UndoRedoCommand[]>;

  setActiveTool: (tool: DrawingType | null) => void;
  setSelectedDrawingId: (id: number | null) => void;
  
  loadDrawings: (symbol: string, timeframe: string, market: Market) => Promise<void>;
  addDrawing: (symbol: string, timeframe: string, market: Market, type: DrawingType, payload: DrawingPayload) => Promise<void>;
  updateDrawing: (symbol: string, timeframe: string, id: number, payload: DrawingPayload) => Promise<void>;
  deleteDrawing: (symbol: string, timeframe: string, id: number) => Promise<void>;
  
  // Undo/Redo actions
  pushUndoCommand: (paneKey: string, command: UndoRedoCommand) => void;
  undo: (symbol: string, timeframe: string, market: Market) => Promise<void>;
  redo: (symbol: string, timeframe: string, market: Market) => Promise<void>;
}

export const useDrawingStore = create<DrawingState>((set, get) => ({
  activeTool: null,
  selectedDrawingId: null,
  drawingsByPane: {},
  loading: false,
  error: null,
  lastModifiedPaneKey: null,
  undoStacks: {},
  redoStacks: {},

  setActiveTool: (tool) => set({ activeTool: tool }),
  setSelectedDrawingId: (id) => set({ selectedDrawingId: id }),

  loadDrawings: async (symbol, timeframe, market) => {
    const paneKey = `${symbol}:${timeframe}`;
    set({ loading: true, error: null });
    try {
      const res = await fetch(`${API_URL}/api/drawings?symbol=${encodeURIComponent(symbol)}&timeframe=${timeframe}&market=${market}`);
      if (!res.ok) throw new Error('Failed to load drawings');
      const data = await res.json();
      if (data.success) {
        set((state) => ({
          drawingsByPane: {
            ...state.drawingsByPane,
            [paneKey]: data.data,
          },
        }));
      } else {
        throw new Error(data.error || 'Unknown database error');
      }
    } catch (err: any) {
      set({ error: err.message });
    } finally {
      set({ loading: false });
    }
  },

  addDrawing: async (symbol, timeframe, market, type, payload) => {
    const paneKey = `${symbol}:${timeframe}`;
    try {
      const res = await fetch(`${API_URL}/api/drawings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workspace_id: 1,
          symbol,
          market,
          timeframe,
          type,
          payload,
        }),
      });
      if (!res.ok) throw new Error('Failed to save drawing');
      const data = await res.json();
      if (data.success) {
        const newDrawing = data.data;
        set((state) => {
          const currentPaneDrawings = state.drawingsByPane[paneKey] || [];
          return {
            lastModifiedPaneKey: paneKey,
            drawingsByPane: {
              ...state.drawingsByPane,
              [paneKey]: [...currentPaneDrawings, newDrawing],
            },
          };
        });

        // Add to undo stack: if we undo, we delete this drawing ID
        get().pushUndoCommand(paneKey, {
          type: 'create',
          drawingId: newDrawing.id,
        });
      }
    } catch (err: any) {
      console.error(err.message);
    }
  },

  updateDrawing: async (symbol, timeframe, id, payload) => {
    const paneKey = `${symbol}:${timeframe}`;
    const drawings = get().drawingsByPane[paneKey] || [];
    const drawingToUpdate = drawings.find((d) => d.id === id);
    if (!drawingToUpdate) return;

    // Track old payload for undo
    const oldPayload = JSON.parse(JSON.stringify(drawingToUpdate.payload));

    // Update locally first for immediate UI responsiveness
    set((state) => {
      const paneDrawings = state.drawingsByPane[paneKey] || [];
      return {
        lastModifiedPaneKey: paneKey,
        drawingsByPane: {
          ...state.drawingsByPane,
          [paneKey]: paneDrawings.map((d) => (d.id === id ? { ...d, payload } : d)),
        },
      };
    });

    try {
      const res = await fetch(`${API_URL}/api/drawings/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ payload }),
      });
      if (!res.ok) throw new Error('Failed to update drawing on server');
      
      // Push undo command
      get().pushUndoCommand(paneKey, {
        type: 'update',
        drawingId: id,
        payload: oldPayload, // store the old payload to restore it on undo
      });
    } catch (err: any) {
      console.error(err.message);
      // Revert locally on failure
      set((state) => {
        const paneDrawings = state.drawingsByPane[paneKey] || [];
        return {
          drawingsByPane: {
            ...state.drawingsByPane,
            [paneKey]: paneDrawings.map((d) => (d.id === id ? { ...d, payload: oldPayload } : d)),
          },
        };
      });
    }
  },

  deleteDrawing: async (symbol, timeframe, id) => {
    const paneKey = `${symbol}:${timeframe}`;
    const drawings = get().drawingsByPane[paneKey] || [];
    const drawingToDelete = drawings.find((d) => d.id === id);
    if (!drawingToDelete) return;

    // Save for undo restoring
    const savedType = drawingToDelete.type;
    const savedPayload = JSON.parse(JSON.stringify(drawingToDelete.payload));

    // Delete locally first
    set((state) => {
      const paneDrawings = state.drawingsByPane[paneKey] || [];
      return {
        lastModifiedPaneKey: paneKey,
        selectedDrawingId: state.selectedDrawingId === id ? null : state.selectedDrawingId,
        drawingsByPane: {
          ...state.drawingsByPane,
          [paneKey]: paneDrawings.filter((d) => d.id !== id),
        },
      };
    });

    try {
      const res = await fetch(`${API_URL}/api/drawings/${id}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Failed to delete drawing on server');

      // Push undo command
      get().pushUndoCommand(paneKey, {
        type: 'delete',
        drawingId: id,
        drawingData: {
          type: savedType,
          payload: savedPayload,
        },
      });
    } catch (err: any) {
      console.error(err.message);
      // Revert locally on failure
      set((state) => {
        const paneDrawings = state.drawingsByPane[paneKey] || [];
        return {
          drawingsByPane: {
            ...state.drawingsByPane,
            [paneKey]: [...paneDrawings, drawingToDelete],
          },
        };
      });
    }
  },

  pushUndoCommand: (paneKey, command) => {
    set((state) => {
      const paneUndo = state.undoStacks[paneKey] || [];
      return {
        undoStacks: {
          ...state.undoStacks,
          [paneKey]: [...paneUndo, command],
        },
        // Clear redo stack on new user actions
        redoStacks: {
          ...state.redoStacks,
          [paneKey]: [],
        },
      };
    });
  },

  undo: async (symbol, timeframe, market) => {
    const paneKey = `${symbol}:${timeframe}`;
    const undoStack = get().undoStacks[paneKey] || [];
    if (undoStack.length === 0) return;

    const command = undoStack[undoStack.length - 1];
    const restUndo = undoStack.slice(0, -1);

    // Apply the undo action
    if (command.type === 'create') {
      // Undo creation => delete it
      const id = command.drawingId;
      const drawings = get().drawingsByPane[paneKey] || [];
      const d = drawings.find((x) => x.id === id);
      if (d) {
        // Optimistic delete
        set((state) => ({
          drawingsByPane: {
            ...state.drawingsByPane,
            [paneKey]: (state.drawingsByPane[paneKey] || []).filter((x) => x.id !== id),
          },
        }));

        try {
          await fetch(`${API_URL}/api/drawings/${id}`, { method: 'DELETE' });
          // Push redo command
          set((state) => {
            const paneRedo = state.redoStacks[paneKey] || [];
            return {
              undoStacks: { ...state.undoStacks, [paneKey]: restUndo },
              redoStacks: {
                ...state.redoStacks,
                [paneKey]: [
                  ...paneRedo,
                  {
                    type: 'create',
                    drawingId: id,
                    drawingData: { type: d.type, payload: d.payload },
                  },
                ],
              },
            };
          });
        } catch (e) {
          console.error(e);
          // Restore
          get().loadDrawings(symbol, timeframe, market);
        }
      }
    } else if (command.type === 'update') {
      // Undo update => restore old payload
      const id = command.drawingId;
      const drawings = get().drawingsByPane[paneKey] || [];
      const currentD = drawings.find((x) => x.id === id);
      if (currentD && command.payload) {
        const currentPayload = JSON.parse(JSON.stringify(currentD.payload));
        const targetPayload = command.payload;

        set((state) => ({
          drawingsByPane: {
            ...state.drawingsByPane,
            [paneKey]: (state.drawingsByPane[paneKey] || []).map((x) =>
              x.id === id ? { ...x, payload: targetPayload } : x
            ),
          },
        }));

        try {
          await fetch(`${API_URL}/api/drawings/${id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ payload: targetPayload }),
          });
          // Push redo command
          set((state) => {
            const paneRedo = state.redoStacks[paneKey] || [];
            return {
              undoStacks: { ...state.undoStacks, [paneKey]: restUndo },
              redoStacks: {
                ...state.redoStacks,
                [paneKey]: [
                  ...paneRedo,
                  {
                    type: 'update',
                    drawingId: id,
                    payload: currentPayload, // redo will restore the updated payload
                  },
                ],
              },
            };
          });
        } catch (e) {
          console.error(e);
          get().loadDrawings(symbol, timeframe, market);
        }
      }
    } else if (command.type === 'delete') {
      // Undo delete => recreate the drawing
      if (command.drawingData) {
        try {
          const res = await fetch(`${API_URL}/api/drawings`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              workspace_id: 1,
              symbol,
              market,
              timeframe,
              type: command.drawingData.type,
              payload: command.drawingData.payload,
            }),
          });
          if (!res.ok) throw new Error('Failed to recreate drawing');
          const data = await res.json();
          if (data.success) {
            const newD = data.data;
            set((state) => {
              const currentPaneDrawings = state.drawingsByPane[paneKey] || [];
              const paneRedo = state.redoStacks[paneKey] || [];
              return {
                drawingsByPane: {
                  ...state.drawingsByPane,
                  [paneKey]: [...currentPaneDrawings, newD],
                },
                undoStacks: { ...state.undoStacks, [paneKey]: restUndo },
                redoStacks: {
                  ...state.redoStacks,
                  [paneKey]: [
                    ...paneRedo,
                    {
                      type: 'delete',
                      drawingId: newD.id,
                    },
                  ],
                },
              };
            });
          }
        } catch (e) {
          console.error(e);
        }
      }
    }
  },

  redo: async (symbol, timeframe, market) => {
    const paneKey = `${symbol}:${timeframe}`;
    const redoStack = get().redoStacks[paneKey] || [];
    if (redoStack.length === 0) return;

    const command = redoStack[redoStack.length - 1];
    const restRedo = redoStack.slice(0, -1);

    if (command.type === 'create') {
      // Redo creation => recreate the drawing (post to server)
      if (command.drawingData) {
        try {
          const res = await fetch(`${API_URL}/api/drawings`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              workspace_id: 1,
              symbol,
              market,
              timeframe,
              type: command.drawingData.type,
              payload: command.drawingData.payload,
            }),
          });
          if (res.ok) {
            const data = await res.json();
            const newD = data.data;
            set((state) => {
              const currentPaneDrawings = state.drawingsByPane[paneKey] || [];
              const paneUndo = state.undoStacks[paneKey] || [];
              return {
                drawingsByPane: {
                  ...state.drawingsByPane,
                  [paneKey]: [...currentPaneDrawings, newD],
                },
                redoStacks: { ...state.redoStacks, [paneKey]: restRedo },
                undoStacks: {
                  ...state.undoStacks,
                  [paneKey]: [
                    ...paneUndo,
                    {
                      type: 'create',
                      drawingId: newD.id,
                    },
                  ],
                },
              };
            });
          }
        } catch (e) {
          console.error(e);
        }
      }
    } else if (command.type === 'update') {
      // Redo update => apply payload
      const id = command.drawingId;
      const drawings = get().drawingsByPane[paneKey] || [];
      const currentD = drawings.find((x) => x.id === id);
      if (currentD && command.payload) {
        const currentPayload = JSON.parse(JSON.stringify(currentD.payload));
        const targetPayload = command.payload;

        set((state) => ({
          drawingsByPane: {
            ...state.drawingsByPane,
            [paneKey]: (state.drawingsByPane[paneKey] || []).map((x) =>
              x.id === id ? { ...x, payload: targetPayload } : x
            ),
          },
        }));

        try {
          await fetch(`${API_URL}/api/drawings/${id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ payload: targetPayload }),
          });
          set((state) => {
            const paneUndo = state.undoStacks[paneKey] || [];
            return {
              redoStacks: { ...state.redoStacks, [paneKey]: restRedo },
              undoStacks: {
                ...state.undoStacks,
                [paneKey]: [
                  ...paneUndo,
                  {
                    type: 'update',
                    drawingId: id,
                    payload: currentPayload,
                  },
                ],
              },
            };
          });
        } catch (e) {
          console.error(e);
          get().loadDrawings(symbol, timeframe, market);
        }
      }
    } else if (command.type === 'delete') {
      // Redo delete => delete again
      const id = command.drawingId;
      set((state) => ({
        drawingsByPane: {
          ...state.drawingsByPane,
          [paneKey]: (state.drawingsByPane[paneKey] || []).filter((x) => x.id !== id),
        },
      }));

      try {
        const res = await fetch(`${API_URL}/api/drawings/${id}`, { method: 'DELETE' });
        if (res.ok) {
          set((state) => {
            const paneUndo = state.undoStacks[paneKey] || [];
            return {
              redoStacks: { ...state.redoStacks, [paneKey]: restRedo },
              undoStacks: {
                ...state.undoStacks,
                [paneKey]: [
                  ...paneUndo,
                  {
                    type: 'delete',
                    drawingId: id,
                  },
                ],
              },
            };
          });
        }
      } catch (e) {
        console.error(e);
        get().loadDrawings(symbol, timeframe, market);
      }
    }
  },
}));
