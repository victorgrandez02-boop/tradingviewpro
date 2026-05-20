'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createChart, IChartApi, LineSeries } from 'lightweight-charts';
import { Candle } from '@trading/shared';
import { calculateRSI } from '@trading/indicators';

interface RsiChartProps {
  candles: Candle[];
  onChartCreated?: (chart: IChartApi) => void;
}

export function RsiChart({ candles, onChartCreated }: RsiChartProps) {
  const chartContainerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const rsiSeriesRef = useRef<any>(null);
  const overboughtSeriesRef = useRef<any>(null);
  const oversoldSeriesRef = useRef<any>(null);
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
    rsiSeriesRef.current = chart.addSeries(LineSeries, {
      color: '#E040FB',
      lineWidth: 2,
      title: 'RSI 14',
    });

    overboughtSeriesRef.current = chart.addSeries(LineSeries, { color: 'rgba(239, 83, 80, 0.25)', lineWidth: 1, lineStyle: 3 });
    oversoldSeriesRef.current = chart.addSeries(LineSeries, { color: 'rgba(38, 166, 154, 0.25)', lineWidth: 1, lineStyle: 3 });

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
    if (!chartRef.current || !rsiSeriesRef.current || candles.length === 0) return;

    const isInitial = lastCandleCountRef.current === 0;
    const isTickUpdate = !isInitial && (candles.length === lastCandleCountRef.current || candles.length === lastCandleCountRef.current + 1);

    const rsiValues = calculateRSI(candles, 14);

    if (isInitial || !isTickUpdate) {
      // Carga de histórico
      const rsiData = rsiValues
        .map((v: any) => ({ time: (v.time / 1000) as any, value: v.value ?? undefined }))
        .filter((v: any) => v.value !== undefined) as any[];
        
      rsiSeriesRef.current.setData(rsiData);
      overboughtSeriesRef.current.setData(candles.map(c => ({ time: (c.time / 1000) as any, value: 70 })));
      oversoldSeriesRef.current.setData(candles.map(c => ({ time: (c.time / 1000) as any, value: 30 })));
    } else {
      // Ticks en tiempo real
      const lastCandle = candles[candles.length - 1];
      const lastTimeSec = (lastCandle.time / 1000) as any;
      const lastVal = rsiValues[rsiValues.length - 1];

      if (lastVal && lastVal.value !== null && lastVal.value !== undefined) {
        rsiSeriesRef.current.update({ time: lastTimeSec, value: lastVal.value });
      }
      overboughtSeriesRef.current.update({ time: lastTimeSec, value: 70 });
      oversoldSeriesRef.current.update({ time: lastTimeSec, value: 30 });
    }

    lastCandleCountRef.current = candles.length;
  }, [candles, initTrigger]);

  return <div ref={chartContainerRef} className="w-full h-full min-h-[85px] bg-[#0b0d10]" />;
}
