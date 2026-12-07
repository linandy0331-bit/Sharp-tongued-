// ── 轉盤數學（核心修正）──
// 指針固定在正上方（12 點鐘）。第 i 格在轉盤座標佔 [i*seg, (i+1)*seg)，從正上方順時針量。
// 轉盤順時針轉了 θ 度後，指針底下的轉盤角度 = (-θ) mod 360。
// 舊版指針畫在右邊、計算卻用上方，所以「箭頭指到的」跟「跳出來的」不一樣。
export function indexAt(theta: number, n: number) {
  const seg = 360 / n;
  const under = (((-theta) % 360) + 360) % 360;
  return Math.floor(under / seg) % n;
}
export function targetFor(start: number, winner: number, n: number, spins: number, jitter = Math.random()) {
  const seg = 360 / n;
  const phi = (winner + 0.15 + 0.7 * jitter) * seg; // 避開格線，不會停在邊界上吵架
  const need = ((((-phi - start) % 360) + 360) % 360);
  return start + spins * 360 + need;
}

