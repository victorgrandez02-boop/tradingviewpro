export interface Candle {
  symbol: string;
  market: string;
  timeframe: string;
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export type Timeframe = '1m' | '5m' | '15m' | '30m' | '1h' | '4h' | '1d' | '1w';
export type Market = 'stocks' | 'crypto';

export type DrawingType = 
  | 'trendline' 
  | 'horizontal_ray' 
  | 'text' 
  | 'long_position' 
  | 'short_position'
  | 'fibonacci'
  | 'parallel_channel'
  | 'anchored_vwap'
  | 'anchored_volume_profile';

export interface ChartPoint {
  time: number; // millisecond timestamp
  price: number;
}

export interface TrendlinePayload {
  point1: ChartPoint;
  point2: ChartPoint;
  color?: string;
  width?: number;
}

export interface HorizontalRayPayload {
  point1: ChartPoint;
  color?: string;
  width?: number;
}

export interface TextPayload {
  point1: ChartPoint;
  text: string;
  color?: string;
  fontSize?: number;
}

export interface PositionPayload {
  entryPoint: ChartPoint;
  targetPrice: number;
  stopPrice: number;
  entryColor?: string;
  targetColor?: string;
  stopColor?: string;
}

export interface FibonacciPayload {
  point1: ChartPoint;
  point2: ChartPoint;
  levels?: number[];
  color?: string;
}

export interface ParallelChannelPayload {
  point1: ChartPoint;
  point2: ChartPoint;
  point3: ChartPoint;
  color?: string;
}

export interface AnchoredVwapPayload {
  anchorTime: number;
  anchorPrice?: number;
  color?: string;
  width?: number;
}

export interface AnchoredVolumeProfilePayload {
  anchorTime: number;
  anchorPrice?: number;
  numBins?: number;
  color?: string;
}

export type DrawingPayload = 
  | TrendlinePayload 
  | HorizontalRayPayload 
  | TextPayload 
  | PositionPayload
  | FibonacciPayload
  | ParallelChannelPayload
  | AnchoredVwapPayload
  | AnchoredVolumeProfilePayload;

export interface Drawing {
  id: number;
  workspace_id: number;
  symbol: string;
  market: Market;
  timeframe: string;
  type: DrawingType;
  payload: DrawingPayload;
  created_at?: string;
  updated_at?: string;
}

