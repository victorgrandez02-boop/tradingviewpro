'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createChart, IChartApi, LineSeries, HistogramSeries } from 'lightweight-charts';
import { Candle } from '@trading/shared';
import { calculateMACD } from '@trading/indicators';

interface MacdChartProps {
  candles: Candle[];
  onChartCreated?: (chart: IChartApi) => void;
}

export function MacdChart({ candles, onChartCreated }: MacdChartProps) {
  const chartContainerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const macdLineRef = useRef<any>(null);
  const signalLineRef = useRef<any>(null);
  const histogramRef = useRef<any>(null);
  const [initTrigger, setInitTrigger] = useState(0);

  // Guardar cantidad de velas para distinguir carga inicial de ticks en tiempo real
  const lastCandleCountRef = useRef<number>(0);

  // Reset del contador de velas al montar de cero
  useEffect(() => {
    lastCandleCountRef.current = 0;
  }, []);

  // 1. Inicializar Gráfico una sola vez en el montaje
  useEffect(() => {
    if (!chartContainerRef.current) return;

    if (chartRef.current) {
      chartRef.current.remove();
      chartRef.current = null;
    }

    const chart = createChart(chartContainerRef.current, {
      layout: {
        background: { color: '#0b0d10' },
        textColor: '#d1d4dc',
      },
      grid: {
        vertLines: { color: 'rgba(42, 46, 57, 0.1)' },
        horzLines: { color: 'rgba(42, 46, 57, 0.1)' },
      },
      timeScale: {
        borderColor: 'rgba(197, 203, 206, 0.1)',
        visible: false,
      },
      rightPriceScale: {
        borderColor: 'rgba(197, 203, 206, 0.1)',
      },
      width: chartContainerRef.current.clientWidth,
      height: chartContainerRef.current.clientHeight || 85,
    });

    chartRef.current = chart;

    // Series
    macdLineRef.current = chart.addSeries(LineSeries, {
      color: '#2962FF',
      lineWidth: 1,
      title: 'MACD',
    });

    signalLineRef.current = chart.addSeries(LineSeries, {
      color: '#FF6D00',
      lineWidth: 1,
      title: 'Signal',
    });

    histogramRef.current = chart.addSeries(HistogramSeries, {
      color: '#26a69a',
      title: 'Hist',
    });

    if (onChartCreated) {
      onChartCreated(chart);
    }

    lastCandleCountRef.current = 0;
    setInitTrigger(prev => prev + 1);

    const handleResize = () => {
      if (chartRef.current && chartContainerRef.current) {
        chartRef.current.resize(chartContainerRef.current.clientWidth, chartContainerRef.current.clientHeight);
      }
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      if (chartRef.current) {
        chartRef.current.remove();
        chartRef.current = null;
      }
    };
  }, []);

  // 2. Actualizar datos de la serie (con soporte de update)
  useEffect(() => {
    if (!chartRef.current || !macdLineRef.current || candles.length === 0) return;

    const isInitial = lastCandleCountRef.current === 0;
    const isTickUpdate = !isInitial && (candles.length === lastCandleCountRef.current || candles.length === lastCandleCountRef.current + 1);

    const macdValues = calculateMACD(candles);

    if (isInitial || !isTickUpdate) {
      // Carga de histórico completo
      macdLineRef.current.setData(
        macdValues
          .map((v: any) => ({ time: (v.time / 1000) as any, value: v.macd ?? undefined }))
          .filter((v: any) => v.value !== undefined) as any[]
      );

      signalLineRef.current.setData(
        macdValues
          .map((v: any) => ({ time: (v.time / 1000) as any, value: v.signal ?? undefined }))
          .filter((v: any) => v.value !== undefined) as any[]
      );

      histogramRef.current.setData(
        macdValues
          .map((v: any) => ({
            time: (v.time / 1000) as any,
            value: v.histogram ?? undefined,
            color: (v.histogram ?? 0) >= 0 ? 'rgba(38, 166, 154, 0.4)' : 'rgba(239, 83, 80, 0.4)',
          }))
          .filter((v: any) => v.value !== undefined) as any[]
      );
    } else {
      // Ticks en tiempo real
      const lastCandle = candles[candles.length - 1];
      const lastTimeSec = (lastCandle.time / 1000) as any;
      const lastVal = macdValues[macdValues.length - 1];

      if (lastVal) {
        if (lastVal.macd !== null && lastVal.macd !== undefined) {
          macdLineRef.current.update({ time: lastTimeSec, value: lastVal.macd });
        }
        if (lastVal.signal !== null && lastVal.signal !== undefined) {
          signalLineRef.current.update({ time: lastTimeSec, value: lastVal.signal });
        }
        if (lastVal.histogram !== null && lastVal.histogram !== undefined) {
          histogramRef.current.update({
            time: lastTimeSec,
            value: lastVal.histogram,
            color: lastVal.histogram >= 0 ? 'rgba(38, 166, 154, 0.4)' : 'rgba(239, 83, 80, 0.4)',
          });
        }
      }
    }

    lastCandleCountRef.current = candles.length;
  }, [candles, initTrigger]);

  return <div ref={chartContainerRef} className="w-full h-full min-h-[85px] bg-[#0b0d10]" />;
}
