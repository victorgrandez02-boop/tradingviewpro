export function normalizeSymbolForBinance(internalSymbol: string): string {
  // BTC/USDT -> BTCUSDT
  return internalSymbol.replace('/', '').toUpperCase();
}

export function normalizeSymbolForAlpaca(internalSymbol: string): string {
  // AAPL -> AAPL
  return internalSymbol.toUpperCase();
}
