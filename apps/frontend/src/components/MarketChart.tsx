'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createChart, IChartApi, LineSeries, CandlestickSeries, HistogramSeries } from 'lightweight-charts';
import { Candle } from '@trading/shared';
import { 
  calculateSMA, 
  calculateEMA, 
  calculateVWAP, 
  calculate1DAnchoredMA, 
  calculateIchimoku 
} from '@trading/indicators';
import { DrawingCanvas } from './DrawingCanvas';
import { useMarketStore } from '../store/useMarketStore';

interface MarketChartProps {
  candles: Candle[];
  timeframe: string;
  indicatorsConfig?: {
    showSma200?: boolean;
    showEma21?: boolean;
    showVwap?: boolean;
    showIchimoku?: boolean;
    show1DAnchored?: boolean;
  };
  onChartCreated?: (chart: IChartApi) => void;
}

export function MarketChart({
  candles,
  timeframe,
  indicatorsConfig = { showSma200: true, showEma21: true, showVwap: true, showIchimoku: true, show1DAnchored: true },
  onChartCreated
}: MarketChartProps) {
  const chartContainerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const [initTrigger, setInitTrigger] = useState(0);
  const [chartReady, setChartReady] = useState(false);
  const { activeSymbol, activeMarket } = useMarketStore();

  // Guardar cantidad de velas para distinguir carga inicial de ticks en tiempo real
  const lastCandleCountRef = useRef<number>(0);

  // Series Refs
  const candlestickSeriesRef = useRef<any>(null);
  const volumeSeriesRef = useRef<any>(null);
  const ema21SeriesRef = useRef<any>(null);
  const sma200SeriesRef = useRef<any>(null);
  const vwapSeriesRef = useRef<any>(null);
  const anchoredMASeriesRef = useRef<any>(null);
  const tenkanSeriesRef = useRef<any>(null);
  const kijunSeriesRef = useRef<any>(null);
  const senkouASeriesRef = useRef<any>(null);
  const senkouBSeriesRef = useRef<any>(null);

  // Reset del contador de velas cuando se monta de cero (gracias al key de React)
  useEffect(() => {
    lastCandleCountRef.current = 0;
  }, []);

  // 1. Inicializar estructura del Gráfico e Indicadores una sola vez (o cuando cambie la config)
  useEffect(() => {
    if (!chartContainerRef.current) return;

    // Destruir gráfico previo si existe
    if (chartRef.current) {
      chartRef.current.remove();
      chartRef.current = null;
      setChartReady(false);
    }

    const chart = createChart(chartContainerRef.current, {
      layout: {
        background: { color: '#0b0d10' },
        textColor: '#d1d4dc',
      },
      grid: {
        vertLines: { color: 'rgba(42, 46, 57, 0.2)' },
        horzLines: { color: 'rgba(42, 46, 57, 0.2)' },
      },
      timeScale: {
        borderColor: 'rgba(197, 203, 206, 0.2)',
        timeVisible: true,
        secondsVisible: false,
      },
      rightPriceScale: {
        borderColor: 'rgba(197, 203, 206, 0.2)',
      },
      width: chartContainerRef.current.clientWidth,
      height: chartContainerRef.current.clientHeight || 300,
    });

    chartRef.current = chart;

    // Crear Series
    candlestickSeriesRef.current = chart.addSeries(CandlestickSeries, {
      upColor: '#26a69a',
      downColor: '#ef5350',
      borderVisible: false,
      wickUpColor: '#26a69a',
      wickDownColor: '#ef5350',
    });

    volumeSeriesRef.current = chart.addSeries(HistogramSeries, {
      color: '#26a69a',
      priceFormat: { type: 'volume' },
      priceScaleId: '',
    });
    chart.priceScale('').applyOptions({
      scaleMargins: { top: 0.8, bottom: 0 },
    });

    // Overlays según configuración
    if (indicatorsConfig.showEma21) {
      ema21SeriesRef.current = chart.addSeries(LineSeries, { color: '#2962FF', lineWidth: 1, title: 'EMA 21' });
    } else {
      ema21SeriesRef.current = null;
    }

    if (indicatorsConfig.showSma200) {
      sma200SeriesRef.current = chart.addSeries(LineSeries, { color: '#FF6D00', lineWidth: 2, title: 'SMA 200' });
    } else {
      sma200SeriesRef.current = null;
    }

    if (indicatorsConfig.showVwap) {
      vwapSeriesRef.current = chart.addSeries(LineSeries, { color: '#00E676', lineWidth: 1, title: 'VWAP' });
    } else {
      vwapSeriesRef.current = null;
    }

    if (indicatorsConfig.show1DAnchored) {
      anchoredMASeriesRef.current = chart.addSeries(LineSeries, { color: '#E040FB', lineWidth: 1, title: '1D Anchored EMA 8' });
    } else {
      anchoredMASeriesRef.current = null;
    }

    if (indicatorsConfig.showIchimoku) {
      tenkanSeriesRef.current = chart.addSeries(LineSeries, { color: '#FF3D00', lineWidth: 1, title: 'Tenkan' });
      kijunSeriesRef.current = chart.addSeries(LineSeries, { color: '#9C27B0', lineWidth: 1, title: 'Kijun' });
      senkouASeriesRef.current = chart.addSeries(LineSeries, { color: 'rgba(76, 175, 80, 0.6)', lineWidth: 1, lineStyle: 2, title: 'Senkou A' });
      senkouBSeriesRef.current = chart.addSeries(LineSeries, { color: 'rgba(244, 67, 54, 0.6)', lineWidth: 1, lineStyle: 2, title: 'Senkou B' });
    } else {
      tenkanSeriesRef.current = null;
      kijunSeriesRef.current = null;
      senkouASeriesRef.current = null;
      senkouBSeriesRef.current = null;
    }

    if (onChartCreated) {
      onChartCreated(chart);
    }

    // Reiniciar conteo al recrear el gráfico
    lastCandleCountRef.current = 0;
    setChartReady(true);
    setInitTrigger(prev => prev + 1);

    const handleResize = () => {
      if (chartRef.current && chartContainerRef.current) {
        try {
          chartRef.current.resize(
            chartContainerRef.current.clientWidth,
            chartContainerRef.current.clientHeight
          );
        } catch (err) {
          // Silenciar errores si el chart se desmonta durante el resize
        }
      }
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      if (chartRef.current) {
        try {
          chartRef.current.remove();
        } catch (err) {
          // Silenciar errores durante el desmontado
        }
        chartRef.current = null;
        setChartReady(false);
      }
    };
  }, [indicatorsConfig.showSma200, indicatorsConfig.showEma21, indicatorsConfig.showVwap, indicatorsConfig.showIchimoku, indicatorsConfig.show1DAnchored, timeframe]);

  // 2. Efecto de sincronización y actualización de datos (con soporte optimizado para update)
  useEffect(() => {
    if (!chartRef.current || !candlestickSeriesRef.current || candles.length === 0) return;

    const isInitial = lastCandleCountRef.current === 0;
    // Solo usamos update() si la diferencia de tamaño es <= 1 (es decir, el mismo candle actualizándose o uno nuevo recién agregado)
    const isTickUpdate = !isInitial && (candles.length === lastCandleCountRef.current || candles.length === lastCandleCountRef.current + 1);

    if (isInitial || !isTickUpdate) {
      // --- CARGA INICIAL COMPLETA (setData) ---
      // A. Velas principales
      const candleData = candles.map(c => ({
        time: (c.time / 1000) as any,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
      }));
      candlestickSeriesRef.current.setData(candleData);

      // B. Volumen
      const volumeData = candles.map(c => ({
        time: (c.time / 1000) as any,
        value: c.volume,
        color: c.close >= c.open ? 'rgba(38, 166, 154, 0.4)' : 'rgba(239, 83, 80, 0.4)',
      }));
      volumeSeriesRef.current.setData(volumeData);

      // C. Indicadores Dinámicos (setData para histórico inicial)
      if (ema21SeriesRef.current) {
        const ema21Values = calculateEMA(candles, 21);
        ema21SeriesRef.current.setData(
          ema21Values.map(v => ({ time: (v.time / 1000) as any, value: v.value ?? undefined } as any)).filter(v => v.value !== undefined)
        );
      }

      if (sma200SeriesRef.current) {
        const sma200Values = calculateSMA(candles, 200);
        sma200SeriesRef.current.setData(
          sma200Values.map(v => ({ time: (v.time / 1000) as any, value: v.value ?? undefined } as any)).filter(v => v.value !== undefined)
        );
      }

      if (vwapSeriesRef.current) {
        const vwapValues = calculateVWAP(candles);
        vwapSeriesRef.current.setData(
          vwapValues.map(v => ({ time: (v.time / 1000) as any, value: v.value ?? undefined } as any)).filter(v => v.value !== undefined)
        );
      }

      if (anchoredMASeriesRef.current) {
        const anchoredMAValues = calculate1DAnchoredMA(candles, 8, 'EMA');
        anchoredMASeriesRef.current.setData(
          anchoredMAValues.map(v => ({ time: (v.time / 1000) as any, value: v.value ?? undefined } as any)).filter(v => v.value !== undefined)
        );
      }

      if (indicatorsConfig.showIchimoku && tenkanSeriesRef.current) {
        const ichiValues = calculateIchimoku(candles);
        tenkanSeriesRef.current.setData(
          ichiValues.map(v => ({ time: (v.time / 1000) as any, value: v.tenkan ?? undefined } as any)).filter(v => v.value !== undefined)
        );
        kijunSeriesRef.current.setData(
          ichiValues.map(v => ({ time: (v.time / 1000) as any, value: v.kijun ?? undefined } as any)).filter(v => v.value !== undefined)
        );
        senkouASeriesRef.current.setData(
          ichiValues.map(v => ({ time: (v.time / 1000) as any, value: v.senkouA ?? undefined } as any)).filter(v => v.value !== undefined)
        );
        senkouBSeriesRef.current.setData(
          ichiValues.map(v => ({ time: (v.time / 1000) as any, value: v.senkouB ?? undefined } as any)).filter(v => v.value !== undefined)
        );
      }
    } else {
      // --- ACTUALIZACIÓN REACTIVA INCREMENTAL (update) ---
      const lastCandle = candles[candles.length - 1];
      const lastTimeSec = (lastCandle.time / 1000) as any;

      // A. Velas principales
      candlestickSeriesRef.current.update({
        time: lastTimeSec,
        open: lastCandle.open,
        high: lastCandle.high,
        low: lastCandle.low,
        close: lastCandle.close,
      });

      // B. Volumen
      volumeSeriesRef.current.update({
        time: lastTimeSec,
        value: lastCandle.volume,
        color: lastCandle.close >= lastCandle.open ? 'rgba(38, 166, 154, 0.4)' : 'rgba(239, 83, 80, 0.4)',
      });

      // C. Indicadores Simples (Incrementalmente por update en el último punto)
      if (ema21SeriesRef.current) {
        const ema21Values = calculateEMA(candles, 21);
        const lastVal = ema21Values[ema21Values.length - 1];
        if (lastVal && lastVal.value !== null) {
          ema21SeriesRef.current.update({ time: lastTimeSec, value: lastVal.value });
        }
      }

      if (sma200SeriesRef.current) {
        const sma200Values = calculateSMA(candles, 200);
        const lastVal = sma200Values[sma200Values.length - 1];
        if (lastVal && lastVal.value !== null) {
          sma200SeriesRef.current.update({ time: lastTimeSec, value: lastVal.value });
        }
      }

      if (vwapSeriesRef.current) {
        const vwapValues = calculateVWAP(candles);
        const lastVal = vwapValues[vwapValues.length - 1];
        if (lastVal && lastVal.value !== null) {
          vwapSeriesRef.current.update({ time: lastTimeSec, value: lastVal.value });
        }
      }

      if (anchoredMASeriesRef.current) {
        const anchoredMAValues = calculate1DAnchoredMA(candles, 8, 'EMA');
        const lastVal = anchoredMAValues[anchoredMAValues.length - 1];
        if (lastVal && lastVal.value !== null) {
          anchoredMASeriesRef.current.update({ time: lastTimeSec, value: lastVal.value });
        }
      }

      // D. Ichimoku Cloud (re-cálculo total con setData debido a proyección de 26 barras futuras)
      if (indicatorsConfig.showIchimoku && tenkanSeriesRef.current) {
        const ichiValues = calculateIchimoku(candles);
        tenkanSeriesRef.current.setData(
          ichiValues.map(v => ({ time: (v.time / 1000) as any, value: v.tenkan ?? undefined } as any)).filter(v => v.value !== undefined)
        );
        kijunSeriesRef.current.setData(
          ichiValues.map(v => ({ time: (v.time / 1000) as any, value: v.kijun ?? undefined } as any)).filter(v => v.value !== undefined)
        );
        senkouASeriesRef.current.setData(
          ichiValues.map(v => ({ time: (v.time / 1000) as any, value: v.senkouA ?? undefined } as any)).filter(v => v.value !== undefined)
        );
        senkouBSeriesRef.current.setData(
          ichiValues.map(v => ({ time: (v.time / 1000) as any, value: v.senkouB ?? undefined } as any)).filter(v => v.value !== undefined)
        );
      }
    }

    lastCandleCountRef.current = candles.length;
  }, [candles, initTrigger]);

  return (
    <div className="relative w-full h-full min-h-[180px] overflow-hidden">
      <div ref={chartContainerRef} className="w-full h-full bg-[#0b0d10]" />
      {chartReady && chartRef.current && candlestickSeriesRef.current && (
        <DrawingCanvas
          chart={chartRef.current}
          series={candlestickSeriesRef.current}
          symbol={candles[0]?.symbol || activeSymbol}
          timeframe={timeframe}
          market={(candles[0]?.market || activeMarket) as any}
          containerRef={chartContainerRef}
          candles={candles}
        />
      )}
    </div>
  );
}
