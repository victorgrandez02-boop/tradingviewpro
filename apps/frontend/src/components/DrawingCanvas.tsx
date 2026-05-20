'use client';

import React, { useRef, useEffect, useState, useMemo } from 'react';
import { IChartApi, ISeriesApi } from 'lightweight-charts';
import { useDrawingStore } from '../store/useDrawingStore';
import { Drawing, DrawingType, DrawingPayload, ChartPoint, PositionPayload, Candle } from '@trading/shared';

interface DrawingCanvasProps {
  chart: IChartApi;
  series: ISeriesApi<'Candlestick'>;
  symbol: string;
  timeframe: string;
  market: 'stocks' | 'crypto';
  containerRef: React.RefObject<HTMLDivElement>;
  candles: Candle[];
}

export function DrawingCanvas({
  chart,
  series,
  symbol,
  timeframe,
  market,
  containerRef,
  candles
}: DrawingCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  
  // State from our store
  const {
    activeTool,
    selectedDrawingId,
    drawingsByPane,
    setActiveTool,
    setSelectedDrawingId,
    loadDrawings,
    addDrawing,
    updateDrawing,
    deleteDrawing,
  } = useDrawingStore();

  const paneKey = `${symbol}:${timeframe}`;
  const drawings = useMemo(() => drawingsByPane[paneKey] || [], [drawingsByPane, paneKey]);

  // Local interaction states
  const [tempPoints, setTempPoints] = useState<ChartPoint[]>([]);
  const [hoveredDrawingId, setHoveredDrawingId] = useState<number | null>(null);
  const [hoveredHandleIdx, setHoveredHandleIdx] = useState<number | null>(null); // -1 = body, 0 = pt1, 1 = pt2, etc.
  const [isDragging, setIsDragging] = useState(false);
  const [dragStartMouse, setDragStartMouse] = useState<{ x: number; y: number } | null>(null);
  const [dragStartPayload, setDragStartPayload] = useState<any>(null);
  const [mousePos, setMousePos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  // CSS pointer-events handler: Enable overlay pointer interactions only when drawing, dragging, or hovering drawings.
  const isInteractive = activeTool !== null || hoveredDrawingId !== null || isDragging;

  // Load drawings on mount or when symbol/timeframe changes
  useEffect(() => {
    loadDrawings(symbol, timeframe, market);
    setSelectedDrawingId(null);
    setTempPoints([]);
  }, [symbol, timeframe, market, loadDrawings, setSelectedDrawingId]);

  // Handle hover detection at container level when canvas pointer-events are disabled
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handleContainerMouseMove = (e: MouseEvent) => {
      if (isInteractive) return;

      const rect = container.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

      const interaction = checkInteractionAtCoordinates(x, y);
      if (interaction) {
        setHoveredDrawingId(interaction.drawingId);
        setHoveredHandleIdx(interaction.handleIdx);
      } else {
        setHoveredDrawingId(null);
        setHoveredHandleIdx(null);
      }
    };

    container.addEventListener('mousemove', handleContainerMouseMove);
    return () => {
      container.removeEventListener('mousemove', handleContainerMouseMove);
    };
  }, [containerRef, isInteractive, drawings, candles, chart, series, selectedDrawingId]);

  // Subscribe to visible range changes (scroll/zoom) in Lightweight Charts
  useEffect(() => {
    if (!chart) return;

    const handleRangeChange = () => {
      try {
        draw();
      } catch (err) {
        // Silenciar errores durante el redibujado tras desmontar
      }
    };

    try {
      chart.timeScale().subscribeVisibleLogicalRangeChange(handleRangeChange);
    } catch (err) {
      // Silenciar
    }

    return () => {
      try {
        chart.timeScale().unsubscribeVisibleLogicalRangeChange(handleRangeChange);
      } catch (err) {
        // Silenciar si el chart ya fue destruido por el componente padre
      }
    };
  }, [chart]);

  // Continuous canvas alignment checking
  useEffect(() => {
    const interval = setInterval(resizeAndAlignCanvas, 100);
    return () => clearInterval(interval);
  }, []);

  // Redraw canvas whenever layout, coordinates, mouse position, or data changes
  useEffect(() => {
    resizeAndAlignCanvas();
    draw();
  }, [drawings, tempPoints, hoveredDrawingId, selectedDrawingId, mousePos, candles]);

  // Resize and position the canvas overlay directly on top of the chart drawing area
  const resizeAndAlignCanvas = () => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const lwcCanvas = container.querySelector('canvas');
    if (lwcCanvas) {
      // Set size matching the LWC candlestick canvas
      const width = lwcCanvas.clientWidth;
      const height = lwcCanvas.clientHeight;
      
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;
        canvas.style.left = `${lwcCanvas.offsetLeft}px`;
        canvas.style.top = `${lwcCanvas.offsetTop}px`;
        draw();
      }
    }
  };

  // Convert chart point (time_ms, price) to pixel coordinates (x, y)
  const pointToPixels = (pt: ChartPoint) => {
    if (!chart || !series) return null;
    try {
      const tSec = pt.time / 1000;
      const x = chart.timeScale().timeToCoordinate(tSec as any);
      const y = series.priceToCoordinate(pt.price);
      if (x === null || y === null) return null;
      return { x, y };
    } catch (err) {
      return null;
    }
  };

  // Convert pixel coordinates (x, y) to chart point (time_ms, price)
  const pixelsToPoint = (x: number, y: number): ChartPoint | null => {
    if (!chart || !series) return null;
    try {
      const tSec = chart.timeScale().coordinateToTime(x);
      const price = series.coordinateToPrice(y);
      if (tSec === null || price === null) return null;
      
      // time scale coordinateToTime might return object or number depending on chart config
      const timeMs = typeof tSec === 'number' ? tSec * 1000 : new Date(tSec as any).getTime();
      return { time: timeMs, price };
    } catch (err) {
      return null;
    }
  };

  // Main Draw Function
  const draw = () => {
    try {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.clearRect(0, 0, canvas.width, canvas.height);

    // 1. Draw Saved Drawings
    drawings.forEach((drawing) => {
      const isSelected = drawing.id === selectedDrawingId;
      const isHovered = drawing.id === hoveredDrawingId;
      drawSingleDrawing(ctx, drawing, isSelected, isHovered);
    });

    // 2. Draw Temporary Point (Hover Drawing Line)
    if (activeTool && tempPoints.length > 0) {
      ctx.save();
      ctx.strokeStyle = '#2962FF';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 5]);

      const pt1 = pointToPixels(tempPoints[0]);
      if (pt1) {
        if (activeTool === 'trendline' || activeTool === 'fibonacci') {
          ctx.beginPath();
          ctx.moveTo(pt1.x, pt1.y);
          ctx.lineTo(mousePos.x, mousePos.y);
          ctx.stroke();

          // Draw handle at start
          ctx.beginPath();
          ctx.arc(pt1.x, pt1.y, 4, 0, Math.PI * 2);
          ctx.fillStyle = '#ffffff';
          ctx.fill();
          ctx.strokeStyle = '#2962FF';
          ctx.stroke();

          // If Fibonacci, draw temporary horizontal levels
          if (activeTool === 'fibonacci') {
            const mousePoint = pixelsToPoint(mousePos.x, mousePos.y);
            if (mousePoint) {
              const dy = mousePoint.price - tempPoints[0].price;
              const levels = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1.0];
              const minX = Math.min(pt1.x, mousePos.x);
              const maxX = Math.max(pt1.x, mousePos.x);

              levels.forEach((L: number) => {
                const priceL = tempPoints[0].price + L * dy;
                const yL = series.priceToCoordinate(priceL);
                if (yL !== null) {
                  ctx.beginPath();
                  ctx.moveTo(minX, yL);
                  ctx.lineTo(maxX, yL);
                  ctx.stroke();

                  ctx.fillStyle = '#90A4AE';
                  ctx.font = '9px sans-serif';
                  ctx.fillText(`${(L * 100).toFixed(1)}% ($${priceL.toFixed(2)})`, maxX + 5, yL + 3);
                }
              });
            }
          }
        } else if (activeTool === 'parallel_channel') {
          if (tempPoints.length === 1) {
            // Draw baseline preview
            ctx.beginPath();
            ctx.moveTo(pt1.x, pt1.y);
            ctx.lineTo(mousePos.x, mousePos.y);
            ctx.stroke();
          } else if (tempPoints.length === 2) {
            // Draw full channel preview using pt1, pt2 and mousePos as pt3
            const pt2 = pointToPixels(tempPoints[1]);
            if (pt2) {
              const p3 = mousePos;
              const p4 = {
                x: p3.x + (pt2.x - pt1.x),
                y: p3.y + (pt2.y - pt1.y)
              };

              // Fill
              ctx.fillStyle = 'rgba(41, 98, 255, 0.04)';
              ctx.beginPath();
              ctx.moveTo(pt1.x, pt1.y);
              ctx.lineTo(pt2.x, pt2.y);
              ctx.lineTo(p4.x, p4.y);
              ctx.lineTo(p3.x, p3.y);
              ctx.closePath();
              ctx.fill();

              // Stroke lines
              ctx.beginPath();
              ctx.moveTo(pt1.x, pt1.y);
              ctx.lineTo(pt2.x, pt2.y);
              ctx.moveTo(p3.x, p3.y);
              ctx.lineTo(p4.x, p4.y);
              ctx.moveTo(pt1.x, pt1.y);
              ctx.lineTo(p3.x, p3.y);
              ctx.moveTo(pt2.x, pt2.y);
              ctx.lineTo(p4.x, p4.y);
              ctx.stroke();
            }
          }
        }
      }
      ctx.restore();
    }
    } catch (err) {
      // Silenciar errores durante el redibujado tras desmontar
    }
  };

  const drawSingleDrawing = (
    ctx: CanvasRenderingContext2D,
    drawing: Drawing,
    isSelected: boolean,
    isHovered: boolean
  ) => {
    const type = drawing.type;
    const payload = drawing.payload as any;

    ctx.save();
    
    // Highlight hovered or selected drawings
    ctx.lineWidth = isSelected ? 2.5 : isHovered ? 2 : 1.5;
    ctx.strokeStyle = isSelected ? '#2962FF' : isHovered ? '#64B5F6' : '#90A4AE';
    ctx.fillStyle = isSelected ? '#2962FF' : isHovered ? '#64B5F6' : '#90A4AE';

    if (type === 'trendline' && payload.point1 && payload.point2) {
      const p1 = pointToPixels(payload.point1);
      const p2 = pointToPixels(payload.point2);

      if (p1 && p2) {
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();

        // Draw circles for endpoints if selected
        if (isSelected) {
          [p1, p2].forEach((p) => {
            ctx.beginPath();
            ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
            ctx.fillStyle = '#ffffff';
            ctx.fill();
            ctx.strokeStyle = '#2962FF';
            ctx.lineWidth = 2;
            ctx.stroke();
          });
        }
      }
    } else if (type === 'horizontal_ray' && payload.point1) {
      const p1 = pointToPixels(payload.point1);
      if (p1) {
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(canvasRef.current!.width, p1.y); // Draw to edge
        ctx.stroke();

        if (isSelected) {
          ctx.beginPath();
          ctx.arc(p1.x, p1.y, 5, 0, Math.PI * 2);
          ctx.fillStyle = '#ffffff';
          ctx.fill();
          ctx.strokeStyle = '#2962FF';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      }
    } else if (type === 'text' && payload.point1) {
      const p1 = pointToPixels(payload.point1);
      if (p1) {
        ctx.font = `${payload.fontSize || 12}px sans-serif`;
        ctx.fillStyle = payload.color || '#FBC02D';
        ctx.fillText(payload.text || '', p1.x + 8, p1.y + 4);

        // Draw dot
        ctx.beginPath();
        ctx.arc(p1.x, p1.y, 3, 0, Math.PI * 2);
        ctx.fillStyle = payload.color || '#FBC02D';
        ctx.fill();

        if (isSelected) {
          ctx.beginPath();
          ctx.arc(p1.x, p1.y, 5, 0, Math.PI * 2);
          ctx.fillStyle = '#ffffff';
          ctx.strokeStyle = '#2962FF';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      }
    } else if ((type === 'long_position' || type === 'short_position') && payload.entryPoint) {
      const entry = pointToPixels(payload.entryPoint);
      const targetY = series.priceToCoordinate(payload.targetPrice);
      const stopY = series.priceToCoordinate(payload.stopPrice);

      if (entry && targetY !== null && stopY !== null) {
        const isLong = type === 'long_position';
        const boxWidth = 140; // width of the position card
        const startX = entry.x;

        // Target box (Green)
        const targetH = isLong ? entry.y - targetY : targetY - entry.y;
        const targetTop = isLong ? targetY : entry.y;
        
        ctx.fillStyle = 'rgba(38, 166, 154, 0.18)';
        ctx.fillRect(startX, targetTop, boxWidth, Math.abs(targetH));
        
        ctx.strokeStyle = 'rgba(38, 166, 154, 0.8)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(startX, targetTop, boxWidth, Math.abs(targetH));

        // Stop box (Red)
        const stopH = isLong ? stopY - entry.y : entry.y - stopY;
        const stopTop = isLong ? entry.y : stopY;
        
        ctx.fillStyle = 'rgba(239, 83, 80, 0.18)';
        ctx.fillRect(startX, stopTop, boxWidth, Math.abs(stopH));
        
        ctx.strokeStyle = 'rgba(239, 83, 80, 0.8)';
        ctx.strokeRect(startX, stopTop, boxWidth, Math.abs(stopH));

        // Entry Line (White/Blue)
        ctx.strokeStyle = isSelected ? '#2962FF' : '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(startX, entry.y);
        ctx.lineTo(startX + boxWidth, entry.y);
        ctx.stroke();

        // Calculate and Draw Risk Reward info
        const targetDiff = Math.abs(payload.targetPrice - payload.entryPoint.price);
        const stopDiff = Math.abs(payload.entryPoint.price - payload.stopPrice);
        const rrRatio = stopDiff > 0 ? (targetDiff / stopDiff).toFixed(2) : '0.00';

        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 9px sans-serif';
        const labelText = `${isLong ? 'LONG' : 'SHORT'} R:R ${rrRatio}`;
        ctx.fillText(labelText, startX + 6, entry.y - 6);

        // Draw handles for entry, target, and stop
        if (isSelected) {
          const handles = [
            { x: startX, y: entry.y }, // Entry handle
            { x: startX + boxWidth / 2, y: targetY }, // Target handle
            { x: startX + boxWidth / 2, y: stopY }  // Stop handle
          ];
          handles.forEach((p, idx) => {
            ctx.beginPath();
            ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
            ctx.fillStyle = idx === 0 ? '#2962FF' : idx === 1 ? '#26a69a' : '#ef5350';
            ctx.fill();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 1.5;
            ctx.stroke();
          });
        }
      }
    } else if (type === 'fibonacci' && payload.point1 && payload.point2) {
      const p1 = pointToPixels(payload.point1);
      const p2 = pointToPixels(payload.point2);

      if (p1 && p2) {
        // Draw diagonal swing line
        ctx.strokeStyle = isSelected ? '#2962FF' : isHovered ? '#64B5F6' : 'rgba(144, 164, 174, 0.4)';
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
        ctx.setLineDash([]); // Reset dash

        const dy = payload.point2.price - payload.point1.price;
        const levels = payload.levels || [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1.0];
        const minX = Math.min(p1.x, p2.x);
        const maxX = Math.max(p1.x, p2.x);

        // Render filled bands between consecutive levels for premium UI feel
        const sortedLevels = [...levels].sort((a, b) => a - b);
        const getBandColor = (lvl: number) => {
          if (lvl <= 0.236) return 'rgba(239, 83, 80, 0.04)';  // Red
          if (lvl <= 0.382) return 'rgba(255, 167, 38, 0.04)'; // Orange
          if (lvl <= 0.5) return 'rgba(255, 235, 59, 0.04)';   // Yellow
          if (lvl <= 0.618) return 'rgba(102, 187, 106, 0.04)'; // Green
          if (lvl <= 0.786) return 'rgba(38, 166, 154, 0.04)';  // Teal
          return 'rgba(41, 98, 255, 0.04)';                   // Blue
        };

        for (let i = 0; i < sortedLevels.length - 1; i++) {
          const l1 = sortedLevels[i];
          const l2 = sortedLevels[i + 1];
          const priceL1 = payload.point1.price + l1 * dy;
          const priceL2 = payload.point1.price + l2 * dy;
          const y1 = series.priceToCoordinate(priceL1);
          const y2 = series.priceToCoordinate(priceL2);

          if (y1 !== null && y2 !== null) {
            ctx.fillStyle = getBandColor(l2);
            ctx.fillRect(minX, Math.min(y1, y2), maxX - minX, Math.abs(y2 - y1));
          }
        }

        // Draw level lines and text
        levels.forEach((L: number) => {
          const priceL = payload.point1.price + L * dy;
          const yL = series.priceToCoordinate(priceL);

          if (yL !== null) {
            ctx.strokeStyle = isSelected ? '#2962FF' : isHovered ? '#64B5F6' : 'rgba(144, 164, 174, 0.7)';
            ctx.lineWidth = isSelected ? 1.5 : 1;
            ctx.beginPath();
            ctx.moveTo(minX, yL);
            ctx.lineTo(maxX, yL);
            ctx.stroke();

            ctx.fillStyle = '#ffffff';
            ctx.font = '9px sans-serif';
            ctx.fillText(`${(L * 100).toFixed(1)}% ($${priceL.toFixed(2)})`, maxX + 5, yL + 3);
          }
        });

        // Draw endpoints if selected
        if (isSelected) {
          [p1, p2].forEach((p) => {
            ctx.beginPath();
            ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
            ctx.fillStyle = '#ffffff';
            ctx.fill();
            ctx.strokeStyle = '#2962FF';
            ctx.lineWidth = 2;
            ctx.stroke();
          });
        }
      }
    } else if (type === 'parallel_channel' && payload.point1 && payload.point2 && payload.point3) {
      const p1 = pointToPixels(payload.point1);
      const p2 = pointToPixels(payload.point2);
      const p3 = pointToPixels(payload.point3);

      if (p1 && p2 && p3) {
        // Parallel projection
        const p4 = {
          x: p3.x + (p2.x - p1.x),
          y: p3.y + (p2.y - p1.y)
        };

        // Draw filled zone
        ctx.fillStyle = isSelected ? 'rgba(41, 98, 255, 0.08)' : isHovered ? 'rgba(100, 181, 246, 0.06)' : 'rgba(144, 164, 174, 0.04)';
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.lineTo(p4.x, p4.y);
        ctx.lineTo(p3.x, p3.y);
        ctx.closePath();
        ctx.fill();

        // Stroke border lines
        ctx.strokeStyle = isSelected ? '#2962FF' : isHovered ? '#64B5F6' : 'rgba(144, 164, 174, 0.8)';
        ctx.lineWidth = isSelected ? 2 : isHovered ? 1.5 : 1.2;

        // Baseline (p1 -> p2)
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();

        // Parallel line (p3 -> p4)
        ctx.beginPath();
        ctx.moveTo(p3.x, p3.y);
        ctx.lineTo(p4.x, p4.y);
        ctx.stroke();

        // Side closures
        ctx.save();
        ctx.setLineDash([3, 3]);
        ctx.strokeStyle = isSelected ? 'rgba(41, 98, 255, 0.5)' : 'rgba(144, 164, 174, 0.4)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p3.x, p3.y);
        ctx.moveTo(p2.x, p2.y);
        ctx.lineTo(p4.x, p4.y);
        ctx.stroke();
        ctx.restore();

        // Midline (dashed average of both boundaries)
        ctx.save();
        ctx.strokeStyle = isSelected ? 'rgba(41, 98, 255, 0.4)' : 'rgba(144, 164, 174, 0.3)';
        ctx.lineWidth = 1;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.moveTo((p1.x + p3.x) / 2, (p1.y + p3.y) / 2);
        ctx.lineTo((p2.x + p4.x) / 2, (p2.y + p4.y) / 2);
        ctx.stroke();
        ctx.restore();

        // Handles if selected
        if (isSelected) {
          const handles = [p1, p2, p3];
          handles.forEach((p, idx) => {
            ctx.beginPath();
            ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
            ctx.fillStyle = idx === 2 ? '#26a69a' : '#ffffff';
            ctx.fill();
            ctx.strokeStyle = '#2962FF';
            ctx.lineWidth = 2;
            ctx.stroke();
          });
        }
      }
    } else if (type === 'anchored_vwap' && payload.anchorTime) {
      const startIndex = candles.findIndex((c) => c.time >= payload.anchorTime);
      if (startIndex !== -1) {
        let cumVolume = 0;
        let cumTypicalPriceVolume = 0;
        const vwapPoints: { x: number; y: number }[] = [];

        for (let i = startIndex; i < candles.length; i++) {
          const c = candles[i];
          const typicalPrice = (c.high + c.low + c.close) / 3;
          cumVolume += c.volume;
          cumTypicalPriceVolume += typicalPrice * c.volume;

          const vwapValue = cumVolume > 0 ? cumTypicalPriceVolume / cumVolume : typicalPrice;

          const xCoord = chart.timeScale().timeToCoordinate((c.time / 1000) as any);
          const yCoord = series.priceToCoordinate(vwapValue);

          if (xCoord !== null && yCoord !== null) {
            vwapPoints.push({ x: xCoord, y: yCoord });
          }
        }

        if (vwapPoints.length > 0) {
          ctx.strokeStyle = isSelected ? '#00E5FF' : isHovered ? '#64FFDA' : '#00B0FF';
          ctx.lineWidth = isSelected ? 2.5 : isHovered ? 2 : 1.5;
          ctx.beginPath();
          ctx.moveTo(vwapPoints[0].x, vwapPoints[0].y);
          for (let i = 1; i < vwapPoints.length; i++) {
            ctx.lineTo(vwapPoints[i].x, vwapPoints[i].y);
          }
          ctx.stroke();

          // Render anchor handle if selected
          if (isSelected) {
            const anchorCandle = candles[startIndex];
            const anchorX = chart.timeScale().timeToCoordinate((anchorCandle.time / 1000) as any);
            const anchorY = series.priceToCoordinate(payload.anchorPrice || (anchorCandle.high + anchorCandle.low + anchorCandle.close) / 3);

            if (anchorX !== null && anchorY !== null) {
              ctx.beginPath();
              ctx.arc(anchorX, anchorY, 5, 0, Math.PI * 2);
              ctx.fillStyle = '#00E5FF';
              ctx.fill();
              ctx.strokeStyle = '#ffffff';
              ctx.lineWidth = 1.5;
              ctx.stroke();
            }
          }
        }
      }
    } else if (type === 'anchored_volume_profile' && payload.anchorTime) {
      const startIndex = candles.findIndex((c) => c.time >= payload.anchorTime);
      if (startIndex !== -1) {
        const profileCandles = candles.slice(startIndex);
        if (profileCandles.length > 0) {
          let minPrice = Infinity;
          let maxPrice = -Infinity;
          profileCandles.forEach((c) => {
            if (c.low < minPrice) minPrice = c.low;
            if (c.high > maxPrice) maxPrice = c.high;
          });

          const numBins = payload.numBins || 24;
          const priceRange = maxPrice - minPrice;

          if (priceRange > 0) {
            const binStep = priceRange / numBins;

            const bins = Array.from({ length: numBins }, (_, j) => {
              const pMin = minPrice + j * binStep;
              const pMax = pMin + binStep;
              return {
                priceMin: pMin,
                priceMax: pMax,
                upVolume: 0,
                downVolume: 0,
                totalVolume: 0
              };
            });

            profileCandles.forEach((c) => {
              const isUp = c.close >= c.open;
              const cRange = c.high - c.low;

              if (cRange === 0) {
                const binIdx = Math.min(numBins - 1, Math.max(0, Math.floor((c.close - minPrice) / binStep)));
                if (isUp) {
                  bins[binIdx].upVolume += c.volume;
                } else {
                  bins[binIdx].downVolume += c.volume;
                }
                bins[binIdx].totalVolume += c.volume;
              } else {
                bins.forEach((bin) => {
                  const overlap = Math.max(0, Math.min(c.high, bin.priceMax) - Math.max(c.low, bin.priceMin));
                  if (overlap > 0) {
                    const weight = overlap / cRange;
                    const allocatedVol = weight * c.volume;
                    if (isUp) {
                      bin.upVolume += allocatedVol;
                    } else {
                      bin.downVolume += allocatedVol;
                    }
                    bin.totalVolume += allocatedVol;
                  }
                });
              }
            });

            let maxBinVolume = 0;
            let pocBinIdx = 0;
            bins.forEach((bin, idx) => {
              if (bin.totalVolume > maxBinVolume) {
                maxBinVolume = bin.totalVolume;
                pocBinIdx = idx;
              }
            });

            const pocPrice = bins[pocBinIdx].priceMin + binStep / 2;
            const anchorCandle = candles[startIndex];
            const anchorX = chart.timeScale().timeToCoordinate((anchorCandle.time / 1000) as any);

            if (anchorX !== null) {
              const maxBarWidth = 120;

              bins.forEach((bin) => {
                const yBottom = series.priceToCoordinate(bin.priceMin);
                const yTop = series.priceToCoordinate(bin.priceMax);

                if (yBottom !== null && yTop !== null && bin.totalVolume > 0 && maxBinVolume > 0) {
                  const barHeight = yBottom - yTop;
                  const totalWidth = (bin.totalVolume / maxBinVolume) * maxBarWidth;
                  const upRatio = bin.totalVolume > 0 ? bin.upVolume / bin.totalVolume : 0.5;
                  const upWidth = totalWidth * upRatio;
                  const downWidth = totalWidth - upWidth;

                  // Up Volume (Green)
                  ctx.fillStyle = isSelected ? 'rgba(38, 166, 154, 0.45)' : isHovered ? 'rgba(38, 166, 154, 0.35)' : 'rgba(38, 166, 154, 0.25)';
                  ctx.fillRect(anchorX, yTop, upWidth, barHeight);

                  // Down Volume (Red)
                  ctx.fillStyle = isSelected ? 'rgba(239, 83, 80, 0.45)' : isHovered ? 'rgba(239, 83, 80, 0.35)' : 'rgba(239, 83, 80, 0.25)';
                  ctx.fillRect(anchorX + upWidth, yTop, downWidth, barHeight);

                  ctx.strokeStyle = 'rgba(144, 164, 174, 0.15)';
                  ctx.lineWidth = 0.5;
                  ctx.strokeRect(anchorX, yTop, totalWidth, barHeight);
                }
              });

              // POC Line
              const pocY = series.priceToCoordinate(pocPrice);
              if (pocY !== null) {
                ctx.strokeStyle = '#FF6D00';
                ctx.lineWidth = 2.0;
                ctx.beginPath();
                ctx.moveTo(anchorX, pocY);
                const canvasWidth = canvasRef.current ? canvasRef.current.width : 1000;
                ctx.lineTo(canvasWidth, pocY);
                ctx.stroke();

                ctx.fillStyle = '#FF6D00';
                ctx.font = 'bold 9px sans-serif';
                ctx.fillText(`POC: $${pocPrice.toFixed(2)}`, anchorX + 5, pocY - 4);
              }

              if (isSelected) {
                const anchorY = series.priceToCoordinate(payload.anchorPrice || (anchorCandle.high + anchorCandle.low + anchorCandle.close) / 3);
                if (anchorY !== null) {
                  ctx.beginPath();
                  ctx.arc(anchorX, anchorY, 5, 0, Math.PI * 2);
                  ctx.fillStyle = '#FF6D00';
                  ctx.fill();
                  ctx.strokeStyle = '#ffffff';
                  ctx.lineWidth = 1.5;
                  ctx.stroke();
                }
              }
            }
          }
        }
      }
    }

    ctx.restore();
  };

  // Helper to calculate line distance
  const getDistanceToLine = (px: number, py: number, x1: number, y1: number, x2: number, y2: number) => {
    const A = px - x1;
    const B = py - y1;
    const C = x2 - x1;
    const D = y2 - y1;

    const dot = A * C + B * D;
    const lenSq = C * C + D * D;
    let param = -1;
    if (lenSq !== 0) param = dot / lenSq;

    let xx, yy;

    if (param < 0) {
      xx = x1;
      yy = y1;
    } else if (param > 1) {
      xx = x2;
      yy = y2;
    } else {
      xx = x1 + param * C;
      yy = y1 + param * D;
    }

    const dx = px - xx;
    const dy = py - yy;
    return Math.sqrt(dx * dx + dy * dy);
  };

  // Find drawing or control point under cursor
  const checkInteractionAtCoordinates = (x: number, y: number) => {
    let bestDist = 8; // threshold of 8 pixels
    let foundId: number | null = null;
    let foundHandle: number | null = null; // -1 = body, 0 = pt1, 1 = pt2, etc.

    // Reverse order to check top-most drawings first
    for (let i = drawings.length - 1; i >= 0; i--) {
      const drawing = drawings[i];
      const type = drawing.type;
      const payload = drawing.payload as any;
      const isSelected = drawing.id === selectedDrawingId;

      if (type === 'trendline' && payload.point1 && payload.point2) {
        const p1 = pointToPixels(payload.point1);
        const p2 = pointToPixels(payload.point2);

        if (p1 && p2) {
          // Check handles if selected
          if (isSelected) {
            const d1 = Math.sqrt((x - p1.x) ** 2 + (y - p1.y) ** 2);
            if (d1 < 8) {
              return { drawingId: drawing.id, handleIdx: 0 };
            }
            const d2 = Math.sqrt((x - p2.x) ** 2 + (y - p2.y) ** 2);
            if (d2 < 8) {
              return { drawingId: drawing.id, handleIdx: 1 };
            }
          }

          // Check line body
          const dist = getDistanceToLine(x, y, p1.x, p1.y, p2.x, p2.y);
          if (dist < bestDist) {
            bestDist = dist;
            foundId = drawing.id;
            foundHandle = -1;
          }
        }
      } else if (type === 'horizontal_ray' && payload.point1) {
        const p1 = pointToPixels(payload.point1);
        if (p1) {
          if (isSelected) {
            const d1 = Math.sqrt((x - p1.x) ** 2 + (y - p1.y) ** 2);
            if (d1 < 8) {
              return { drawingId: drawing.id, handleIdx: 0 };
            }
          }

          // Check ray body
          if (x >= p1.x) {
            const dist = Math.abs(y - p1.y);
            if (dist < bestDist) {
              bestDist = dist;
              foundId = drawing.id;
              foundHandle = -1;
            }
          }
        }
      } else if (type === 'text' && payload.point1) {
        const p1 = pointToPixels(payload.point1);
        if (p1) {
          if (isSelected) {
            const d1 = Math.sqrt((x - p1.x) ** 2 + (y - p1.y) ** 2);
            if (d1 < 8) {
              return { drawingId: drawing.id, handleIdx: 0 };
            }
          }

          // Check body box
          const textLength = (payload.text || '').length * 7;
          if (x >= p1.x && x <= p1.x + textLength && y >= p1.y - 12 && y <= p1.y + 8) {
            foundId = drawing.id;
            foundHandle = -1;
            bestDist = 2; // high priority
          }
        }
      } else if (type === 'fibonacci' && payload.point1 && payload.point2) {
        const p1 = pointToPixels(payload.point1);
        const p2 = pointToPixels(payload.point2);

        if (p1 && p2) {
          // Check handles if selected
          if (isSelected) {
            const d1 = Math.sqrt((x - p1.x) ** 2 + (y - p1.y) ** 2);
            if (d1 < 8) return { drawingId: drawing.id, handleIdx: 0 };
            const d2 = Math.sqrt((x - p2.x) ** 2 + (y - p2.y) ** 2);
            if (d2 < 8) return { drawingId: drawing.id, handleIdx: 1 };
          }

          // Check diagonal swing line body
          const dDiagonal = getDistanceToLine(x, y, p1.x, p1.y, p2.x, p2.y);
          if (dDiagonal < bestDist) {
            bestDist = dDiagonal;
            foundId = drawing.id;
            foundHandle = -1;
          }

          // Check horizontal levels lines if cursor is within X bounds of the Fib drawing
          const minX = Math.min(p1.x, p2.x);
          const maxX = Math.max(p1.x, p2.x);
          if (x >= minX - 4 && x <= maxX + 4) {
            const dy = payload.point2.price - payload.point1.price;
            const levels = payload.levels || [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1.0];
            for (let lIdx = 0; lIdx < levels.length; lIdx++) {
              const priceL = payload.point1.price + levels[lIdx] * dy;
              const yL = series.priceToCoordinate(priceL);
              if (yL !== null) {
                const dist = Math.abs(y - yL);
                if (dist < bestDist) {
                  bestDist = dist;
                  foundId = drawing.id;
                  foundHandle = -1;
                }
              }
            }
          }
        }
      } else if (type === 'parallel_channel' && payload.point1 && payload.point2 && payload.point3) {
        const p1 = pointToPixels(payload.point1);
        const p2 = pointToPixels(payload.point2);
        const p3 = pointToPixels(payload.point3);

        if (p1 && p2 && p3) {
          const p4 = {
            x: p3.x + (p2.x - p1.x),
            y: p3.y + (p2.y - p1.y)
          };

          // Check handles if selected
          if (isSelected) {
            const d1 = Math.sqrt((x - p1.x) ** 2 + (y - p1.y) ** 2);
            if (d1 < 8) return { drawingId: drawing.id, handleIdx: 0 };
            const d2 = Math.sqrt((x - p2.x) ** 2 + (y - p2.y) ** 2);
            if (d2 < 8) return { drawingId: drawing.id, handleIdx: 1 };
            const d3 = Math.sqrt((x - p3.x) ** 2 + (y - p3.y) ** 2);
            if (d3 < 8) return { drawingId: drawing.id, handleIdx: 2 };
          }

          // Check edge segments
          const dBase = getDistanceToLine(x, y, p1.x, p1.y, p2.x, p2.y);
          const dParallel = getDistanceToLine(x, y, p3.x, p3.y, p4.x, p4.y);
          const dLeft = getDistanceToLine(x, y, p1.x, p1.y, p3.x, p3.y);
          const dRight = getDistanceToLine(x, y, p2.x, p2.y, p4.x, p4.y);

          const minEdgeDist = Math.min(dBase, dParallel, dLeft, dRight);
          if (minEdgeDist < bestDist) {
            bestDist = minEdgeDist;
            foundId = drawing.id;
            foundHandle = -1;
          }

          // Ray Casting inside the quadrilateral
          const poly = [p1, p2, p4, p3];
          let isInside = false;
          for (let pi = 0, pj = poly.length - 1; pi < poly.length; pj = pi++) {
            const xi = poly[pi].x, yi = poly[pi].y;
            const xj = poly[pj].x, yj = poly[pj].y;
            const intersect = ((yi > y) !== (yj > y))
                && (x < (xj - xi) * (y - yi) / (yj - yi) + xi);
            if (intersect) isInside = !isInside;
          }

          if (isInside) {
            foundId = drawing.id;
            foundHandle = -1;
            bestDist = 4;
          }
        }
      } else if ((type === 'long_position' || type === 'short_position') && payload.entryPoint) {
        const entry = pointToPixels(payload.entryPoint);
        const targetY = series.priceToCoordinate(payload.targetPrice);
        const stopY = series.priceToCoordinate(payload.stopPrice);

        if (entry && targetY !== null && stopY !== null) {
          const boxWidth = 140;

          // Check handles if selected
          if (isSelected) {
            // Target handle (idx 1)
            const dTarget = Math.sqrt((x - (entry.x + boxWidth / 2)) ** 2 + (y - targetY) ** 2);
            if (dTarget < 8) return { drawingId: drawing.id, handleIdx: 1 };

            // Stop handle (idx 2)
            const dStop = Math.sqrt((x - (entry.x + boxWidth / 2)) ** 2 + (y - stopY) ** 2);
            if (dStop < 8) return { drawingId: drawing.id, handleIdx: 2 };

            // Entry handle (idx 0)
            const dEntry = Math.sqrt((x - entry.x) ** 2 + (y - entry.y) ** 2);
            if (dEntry < 8) return { drawingId: drawing.id, handleIdx: 0 };
          }

          // Check body boxes
          const minPriceY = Math.min(entry.y, targetY, stopY);
          const maxPriceY = Math.max(entry.y, targetY, stopY);

          if (x >= entry.x && x <= entry.x + boxWidth && y >= minPriceY && y <= maxPriceY) {
            foundId = drawing.id;
            foundHandle = -1;
            bestDist = 3;
          }
        }
      } else if (type === 'anchored_vwap' && payload.anchorTime) {
        const startIndex = candles.findIndex((c) => c.time >= payload.anchorTime);
        if (startIndex !== -1) {
          let cumVolume = 0;
          let cumTypicalPriceVolume = 0;
          const vwapPoints: { x: number; y: number }[] = [];

          for (let i = startIndex; i < candles.length; i++) {
            const c = candles[i];
            const typicalPrice = (c.high + c.low + c.close) / 3;
            cumVolume += c.volume;
            cumTypicalPriceVolume += typicalPrice * c.volume;

            const vwapValue = cumVolume > 0 ? cumTypicalPriceVolume / cumVolume : typicalPrice;

            const xCoord = chart.timeScale().timeToCoordinate((c.time / 1000) as any);
            const yCoord = series.priceToCoordinate(vwapValue);

            if (xCoord !== null && yCoord !== null) {
              vwapPoints.push({ x: xCoord, y: yCoord });
            }
          }

          if (vwapPoints.length > 0) {
            if (isSelected) {
              const anchorCandle = candles[startIndex];
              const anchorX = chart.timeScale().timeToCoordinate((anchorCandle.time / 1000) as any);
              const anchorY = series.priceToCoordinate(payload.anchorPrice || (anchorCandle.high + anchorCandle.low + anchorCandle.close) / 3);

              if (anchorX !== null && anchorY !== null) {
                const distToAnchor = Math.sqrt((x - anchorX) ** 2 + (y - anchorY) ** 2);
                if (distToAnchor < 8) {
                  return { drawingId: drawing.id, handleIdx: 0 };
                }
              }
            }

            for (let i = 0; i < vwapPoints.length - 1; i++) {
              const p1 = vwapPoints[i];
              const p2 = vwapPoints[i + 1];
              const distToSegment = getDistanceToLine(x, y, p1.x, p1.y, p2.x, p2.y);
              if (distToSegment < 8 && distToSegment < bestDist) {
                bestDist = distToSegment;
                foundId = drawing.id;
                foundHandle = -1;
              }
            }
          }
        }
      } else if (type === 'anchored_volume_profile' && payload.anchorTime) {
        const startIndex = candles.findIndex((c) => c.time >= payload.anchorTime);
        if (startIndex !== -1) {
          const profileCandles = candles.slice(startIndex);
          if (profileCandles.length > 0) {
            let minPrice = Infinity;
            let maxPrice = -Infinity;
            profileCandles.forEach((c) => {
              if (c.low < minPrice) minPrice = c.low;
              if (c.high > maxPrice) maxPrice = c.high;
            });

            const numBins = payload.numBins || 24;
            const priceRange = maxPrice - minPrice;

            if (priceRange > 0) {
              const binStep = priceRange / numBins;

              const bins = Array.from({ length: numBins }, (_, j) => {
                const pMin = minPrice + j * binStep;
                const pMax = pMin + binStep;
                return {
                  priceMin: pMin,
                  priceMax: pMax,
                  totalVolume: 0
                };
              });

              profileCandles.forEach((c) => {
                const cRange = c.high - c.low;
                if (cRange === 0) {
                  const binIdx = Math.min(numBins - 1, Math.max(0, Math.floor((c.close - minPrice) / binStep)));
                  bins[binIdx].totalVolume += c.volume;
                } else {
                  bins.forEach((bin) => {
                    const overlap = Math.max(0, Math.min(c.high, bin.priceMax) - Math.max(c.low, bin.priceMin));
                    if (overlap > 0) {
                      bin.totalVolume += (overlap / cRange) * c.volume;
                    }
                  });
                }
              });

              let maxBinVolume = 0;
              let pocBinIdx = 0;
              bins.forEach((bin, idx) => {
                if (bin.totalVolume > maxBinVolume) {
                  maxBinVolume = bin.totalVolume;
                  pocBinIdx = idx;
                }
              });

              const pocPrice = bins[pocBinIdx].priceMin + binStep / 2;
              const anchorCandle = candles[startIndex];
              const anchorX = chart.timeScale().timeToCoordinate((anchorCandle.time / 1000) as any);

              if (anchorX !== null) {
                if (isSelected) {
                  const anchorY = series.priceToCoordinate(payload.anchorPrice || (anchorCandle.high + anchorCandle.low + anchorCandle.close) / 3);
                  if (anchorY !== null) {
                    const distToAnchor = Math.sqrt((x - anchorX) ** 2 + (y - anchorY) ** 2);
                    if (distToAnchor < 8) {
                      return { drawingId: drawing.id, handleIdx: 0 };
                    }
                  }
                }

                const pocY = series.priceToCoordinate(pocPrice);
                if (pocY !== null && x >= anchorX) {
                  if (Math.abs(y - pocY) < 8) {
                    return { drawingId: drawing.id, handleIdx: -1 };
                  }
                }

                const maxBarWidth = 120;
                for (let j = 0; j < bins.length; j++) {
                  const bin = bins[j];
                  const yBottom = series.priceToCoordinate(bin.priceMin);
                  const yTop = series.priceToCoordinate(bin.priceMax);

                  if (yBottom !== null && yTop !== null && bin.totalVolume > 0 && maxBinVolume > 0) {
                    const totalWidth = (bin.totalVolume / maxBinVolume) * maxBarWidth;
                    if (x >= anchorX && x <= anchorX + totalWidth && y >= yTop && y <= yBottom) {
                      return { drawingId: drawing.id, handleIdx: -1 };
                    }
                  }
                }
              }
            }
          }
        }
      }
    }

    return foundId !== null ? { drawingId: foundId, handleIdx: foundHandle } : null;
  };

  // Listen to keyboard delete keys
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedDrawingId) {
        // Prevent deleting if typing in some input element
        if (document.activeElement?.tagName === 'INPUT' || document.activeElement?.tagName === 'TEXTAREA') {
          return;
        }
        deleteDrawing(symbol, timeframe, selectedDrawingId);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedDrawingId, symbol, timeframe, deleteDrawing]);

  // Canvas Mouse Event Handlers
  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    setMousePos({ x, y });

    // Dragging Handler
    if (isDragging && selectedDrawingId && dragStartMouse && dragStartPayload) {
      const activeDrawing = drawings.find((d) => d.id === selectedDrawingId);
      if (!activeDrawing) return;

      const ptNow = pixelsToPoint(x, y);
      const ptStart = pixelsToPoint(dragStartMouse.x, dragStartMouse.y);

      if (ptNow && ptStart) {
        const deltaPrice = ptNow.price - ptStart.price;
        const deltaTime = ptNow.time - ptStart.time;

        const payload = JSON.parse(JSON.stringify(activeDrawing.payload)) as any;
        const basePayload = dragStartPayload;

        if (hoveredHandleIdx === -1) {
          // Dragging whole body
          if (activeDrawing.type === 'trendline' || activeDrawing.type === 'fibonacci') {
            payload.point1.price = basePayload.point1.price + deltaPrice;
            payload.point1.time = basePayload.point1.time + deltaTime;
            payload.point2.price = basePayload.point2.price + deltaPrice;
            payload.point2.time = basePayload.point2.time + deltaTime;
          } else if (activeDrawing.type === 'horizontal_ray' || activeDrawing.type === 'text') {
            payload.point1.price = basePayload.point1.price + deltaPrice;
            payload.point1.time = basePayload.point1.time + deltaTime;
          } else if (activeDrawing.type === 'long_position' || activeDrawing.type === 'short_position') {
            payload.entryPoint.price = basePayload.entryPoint.price + deltaPrice;
            payload.entryPoint.time = basePayload.entryPoint.time + deltaTime;
            payload.targetPrice = basePayload.targetPrice + deltaPrice;
            payload.stopPrice = basePayload.stopPrice + deltaPrice;
          } else if (activeDrawing.type === 'parallel_channel') {
            payload.point1.price = basePayload.point1.price + deltaPrice;
            payload.point1.time = basePayload.point1.time + deltaTime;
            payload.point2.price = basePayload.point2.price + deltaPrice;
            payload.point2.time = basePayload.point2.time + deltaTime;
            payload.point3.price = basePayload.point3.price + deltaPrice;
            payload.point3.time = basePayload.point3.time + deltaTime;
          } else if (activeDrawing.type === 'anchored_vwap') {
            payload.anchorTime = basePayload.anchorTime + deltaTime;
            if (basePayload.anchorPrice !== undefined) {
              payload.anchorPrice = basePayload.anchorPrice + deltaPrice;
            }
          } else if (activeDrawing.type === 'anchored_volume_profile') {
            payload.anchorTime = basePayload.anchorTime + deltaTime;
            if (basePayload.anchorPrice !== undefined) {
              payload.anchorPrice = basePayload.anchorPrice + deltaPrice;
            }
          }
        } else {
          // Dragging individual handles
          if (activeDrawing.type === 'trendline' || activeDrawing.type === 'fibonacci') {
            if (hoveredHandleIdx === 0) {
              payload.point1.price = ptNow.price;
              payload.point1.time = ptNow.time;
            } else if (hoveredHandleIdx === 1) {
              payload.point2.price = ptNow.price;
              payload.point2.time = ptNow.time;
            }
          } else if (activeDrawing.type === 'horizontal_ray' || activeDrawing.type === 'text') {
            if (hoveredHandleIdx === 0) {
              payload.point1.price = ptNow.price;
              payload.point1.time = ptNow.time;
            }
          } else if (activeDrawing.type === 'long_position' || activeDrawing.type === 'short_position') {
            if (hoveredHandleIdx === 0) {
              // Move entry level and shift target/stop by the same amount
              const diff = ptNow.price - basePayload.entryPoint.price;
              payload.entryPoint.price = ptNow.price;
              payload.entryPoint.time = ptNow.time;
              payload.targetPrice = basePayload.targetPrice + diff;
              payload.stopPrice = basePayload.stopPrice + diff;
            } else if (hoveredHandleIdx === 1) {
              // Adjust target level
              payload.targetPrice = ptNow.price;
            } else if (hoveredHandleIdx === 2) {
              // Adjust stop level
              payload.stopPrice = ptNow.price;
            }
          } else if (activeDrawing.type === 'parallel_channel') {
            if (hoveredHandleIdx === 0) {
              payload.point1.price = ptNow.price;
              payload.point1.time = ptNow.time;
            } else if (hoveredHandleIdx === 1) {
              payload.point2.price = ptNow.price;
              payload.point2.time = ptNow.time;
            } else if (hoveredHandleIdx === 2) {
              payload.point3.price = ptNow.price;
              payload.point3.time = ptNow.time;
            }
          } else if (activeDrawing.type === 'anchored_vwap') {
            if (hoveredHandleIdx === 0) {
              payload.anchorTime = ptNow.time;
              payload.anchorPrice = ptNow.price;
            }
          } else if (activeDrawing.type === 'anchored_volume_profile') {
            if (hoveredHandleIdx === 0) {
              payload.anchorTime = ptNow.time;
              payload.anchorPrice = ptNow.price;
            }
          }
        }

        // Fast state update locally
        useDrawingStore.setState((state) => ({
          drawingsByPane: {
            ...state.drawingsByPane,
            [paneKey]: (state.drawingsByPane[paneKey] || []).map((d) =>
              d.id === selectedDrawingId ? { ...d, payload } : d
            ),
          },
        }));
      }
      return;
    }

    // Normal Hover Cursor Handlers (Check if mouse is close to drawings)
    if (!activeTool) {
      const interaction = checkInteractionAtCoordinates(x, y);
      if (interaction) {
        setHoveredDrawingId(interaction.drawingId);
        setHoveredHandleIdx(interaction.handleIdx);
      } else {
        setHoveredDrawingId(null);
        setHoveredHandleIdx(null);
      }
    }
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return; // Only left click

    const rect = canvasRef.current!.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    if (activeTool) {
      // --- DRAWING CREATION MODE ---
      const pt = pixelsToPoint(x, y);
      if (!pt) return;

      if (activeTool === 'trendline' || activeTool === 'fibonacci') {
        if (tempPoints.length === 0) {
          // First point
          setTempPoints([pt]);
        } else {
          // Second point => Create and finish
          const payload: DrawingPayload = {
            point1: tempPoints[0],
            point2: pt,
          };
          addDrawing(symbol, timeframe, market, activeTool, payload);
          setTempPoints([]);
          setActiveTool(null);
        }
      } else if (activeTool === 'parallel_channel') {
        if (tempPoints.length === 0) {
          // First point (baseline start)
          setTempPoints([pt]);
        } else if (tempPoints.length === 1) {
          // Second point (baseline end)
          setTempPoints([tempPoints[0], pt]);
        } else if (tempPoints.length === 2) {
          // Third point (offset anchor) => Create and finish
          const payload: DrawingPayload = {
            point1: tempPoints[0],
            point2: tempPoints[1],
            point3: pt,
          };
          addDrawing(symbol, timeframe, market, 'parallel_channel', payload);
          setTempPoints([]);
          setActiveTool(null);
        }
      } else if (activeTool === 'horizontal_ray') {
        const payload: DrawingPayload = {
          point1: pt,
        };
        addDrawing(symbol, timeframe, market, 'horizontal_ray', payload);
        setActiveTool(null);
      } else if (activeTool === 'text') {
        const text = prompt('Escribe el texto para el gráfico:');
        if (text) {
          const payload: DrawingPayload = {
            point1: pt,
            text,
            fontSize: 12,
            color: '#FBC02D',
          };
          addDrawing(symbol, timeframe, market, 'text', payload);
        }
        setActiveTool(null);
      } else if (activeTool === 'long_position' || activeTool === 'short_position') {
        const isLong = activeTool === 'long_position';
        // Estimate default levels (+5% target, -3% stop)
        const targetPrice = isLong ? pt.price * 1.05 : pt.price * 0.95;
        const stopPrice = isLong ? pt.price * 0.97 : pt.price * 1.03;

        const payload: PositionPayload = {
          entryPoint: pt,
          targetPrice,
          stopPrice,
        };
        addDrawing(symbol, timeframe, market, activeTool, payload);
        setActiveTool(null);
      } else if (activeTool === 'anchored_vwap') {
        const payload: DrawingPayload = {
          anchorTime: pt.time,
          anchorPrice: pt.price,
        };
        addDrawing(symbol, timeframe, market, 'anchored_vwap', payload);
        setActiveTool(null);
      } else if (activeTool === 'anchored_volume_profile') {
        const payload: DrawingPayload = {
          anchorTime: pt.time,
          anchorPrice: pt.price,
          numBins: 24,
        };
        addDrawing(symbol, timeframe, market, 'anchored_volume_profile', payload);
        setActiveTool(null);
      }
    } else {
      // --- CURSOR SELECT / DRAG MODE ---
      const interaction = checkInteractionAtCoordinates(x, y);
      if (interaction) {
        setSelectedDrawingId(interaction.drawingId);
        setIsDragging(true);
        setDragStartMouse({ x, y });
        
        const activeDrawing = drawings.find((d) => d.id === interaction.drawingId);
        if (activeDrawing) {
          setDragStartPayload(JSON.parse(JSON.stringify(activeDrawing.payload)));
        }
      } else {
        setSelectedDrawingId(null);
      }
    }
  };

  const handleMouseUp = () => {
    if (isDragging && selectedDrawingId) {
      setIsDragging(false);
      setDragStartMouse(null);

      // Persist the finalized coordinates on server
      const activeDrawing = drawings.find((d) => d.id === selectedDrawingId);
      if (activeDrawing) {
        updateDrawing(symbol, timeframe, selectedDrawingId, activeDrawing.payload);
      }
    }
  };

  return (
    <canvas
      ref={canvasRef}
      className="absolute top-0 left-0 bg-transparent z-10"
      style={{
        pointerEvents: isInteractive ? 'auto' : 'none',
        cursor: isDragging
          ? 'grabbing'
          : hoveredHandleIdx !== null && hoveredHandleIdx >= 0
          ? 'crosshair'
          : hoveredDrawingId !== null
          ? 'pointer'
          : activeTool !== null
          ? 'crosshair'
          : 'default'
      }}
      onMouseMove={handleMouseMove}
      onMouseDown={handleMouseDown}
      onMouseUp={handleMouseUp}
    />
  );
}
