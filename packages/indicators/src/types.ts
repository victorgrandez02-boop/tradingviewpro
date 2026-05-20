export interface SMAOutput {
  time: number;
  value: number | null;
}

export interface EMAOutput {
  time: number;
  value: number | null;
}

export interface RSIOutput {
  time: number;
  value: number | null;
}

export interface MACDOutput {
  time: number;
  macd: number | null;
  signal: number | null;
  histogram: number | null;
}

export interface VWAPOutput {
  time: number;
  value: number | null;
}

export interface IchimokuOutput {
  time: number;
  tenkan: number | null;
  kijun: number | null;
  senkouA: number | null;
  senkouB: number | null;
  chikou: number | null;
}
