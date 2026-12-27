// ============================================================================
// 右上角实时三层战争迷雾交互小地图
// 支持：黑雾(仅显示模糊势力方位) / 灰雾(静态山川城池) / 亮区(实时敌我动向)
// 点击或拖拽小地图可瞬间平移主相机
// ============================================================================

import { GameEngine } from '../engine/GameEngine';
import { FACTION_COLORS } from '../engine/TerracottaAssetFactory';

export class MinimapRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private engine: GameEngine;
  private dragging = false;

  constructor(canvas: HTMLCanvasElement, engine: GameEngine) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.engine = engine;

    const panFromEvent = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const nz = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
      const cxOff = this.engine.currentChunkX * this.engine.terrain.worldSize;
      const czOff = this.engine.currentChunkZ * this.engine.terrain.worldSize;
      const wx = cxOff + (nx - 0.5) * this.engine.terrain.worldSize;
      const wz = czOff + (nz - 0.5) * this.engine.terrain.worldSize;
      this.engine.focusPosition(wx, wz);
    };

    canvas.addEventListener('pointerdown', (e) => {
      this.dragging = true;
      canvas.setPointerCapture(e.pointerId);
      panFromEvent(e);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (this.dragging) panFromEvent(e);
    });
    canvas.addEventListener('pointerup', () => {
      this.dragging = false;
    });
  }

  public render(): void {
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;
    const terrain = this.engine.terrain;
    const fog = this.engine.fog;
    const img = ctx.createImageData(W, H);
    const px = img.data;

    const cxOff = this.engine.currentChunkX * terrain.worldSize;
    const czOff = this.engine.currentChunkZ * terrain.worldSize;
    const inCenter = this.engine.currentChunkX === 0 && this.engine.currentChunkZ === 0;
    const isWinter = this.engine.weather === 'winter';

    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const wx = cxOff + (x / W - 0.5) * terrain.worldSize;
        const wz = czOff + (y / H - 0.5) * terrain.worldSize;
        const vis = this.engine.debugRevealAllFog || !inCenter ? 2 : fog.getVisibilityState(wx, wz);
        const i = (y * W + x) * 4;

        if (vis === 0) {
          px[i] = 16;
          px[i + 1] = 15;
          px[i + 2] = 14;
          px[i + 3] = 255;
          continue;
        }

        const h = inCenter ? terrain.getHeightAt(wx, wz) : this.engine.chunks.sampleInfiniteHeight(wx, wz);
        const biome = inCenter ? terrain.getBiomeAt(wx, wz) : h < terrain.waterLevel ? 'water' : h > 9 ? 'plateau' : 'plain';
        let r = 72;
        let g = 88;
        let b = 52;
        if (biome === 'water') {
          if (isWinter) { r = 174; g = 206; b = 224; }
          else { r = 24; g = 66; b = 82; }
        } else if (isWinter) {
          // 严冬小地图同步呈现实景白雪覆盖！
          r = biome === 'forest' ? 148 : 210;
          g = biome === 'forest' ? 168 : 220;
          b = biome === 'forest' ? 166 : 228;
        } else if (biome === 'ford') {
          r = 128; g = 112; b = 78;
        } else if (biome === 'forest') {
          r = 30; g = 68; b = 46;
        } else if (biome === 'plateau') {
          r = 120; g = 104; b = 72;
        } else if (biome === 'mountain') {
          r = 74; g = 80; b = 82;
        } else if (biome === 'pass') {
          r = 154; g = 128; b = 92;
        } else if (biome === 'basin') {
          r = 68; g = 98; b = 52;
        }

        if (vis === 1) {
          const lum = r * 0.3 + g * 0.59 + b * 0.11;
          r = Math.round(lum * 0.58);
          g = Math.round(lum * 0.54);
          b = Math.round(lum * 0.46);
        }

        px[i] = r;
        px[i + 1] = g;
        px[i + 2] = b;
        px[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);

    const toMini = (wx: number, wz: number) => ({
      x: (((wx - cxOff) / terrain.worldSize) + 0.5) * W,
      y: (((wz - czOff) / terrain.worldSize) + 0.5) * H,
    });

    // 绘制城池（黑雾中绘制模糊虚线势力圈；灰雾/亮区绘制实心城点）
    for (const c of this.engine.cities) {
      const p = toMini(c.x, c.z);
      const vis = this.engine.debugRevealAllFog ? 2 : fog.getVisibilityState(c.x, c.z);
      const col = FACTION_COLORS[c.faction].css;
      if (vis === 0 && c.faction !== 'player') {
        ctx.strokeStyle = `${col}88`;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.arc(p.x, p.y, 11, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      } else {
        ctx.fillStyle = col;
        ctx.strokeStyle = '#fff3d1';
        ctx.lineWidth = 1.2;
        ctx.fillRect(p.x - 4, p.y - 4, 8, 8);
        ctx.strokeRect(p.x - 4, p.y - 4, 8, 8);
      }
    }

    // 绘制实时亮区内的部队点
    for (const l of this.engine.legions) {
      if (l.soldiers <= 0) continue;
      const vis = this.engine.debugRevealAllFog ? 2 : fog.getVisibilityState(l.x, l.z);
      if (l.faction !== 'player' && (vis < 2 || (l.stealth && l.revealedByScoutTimer <= 0))) continue;
      const p = toMini(l.x, l.z);
      ctx.fillStyle = l.unitClass === 'scout' && l.faction === 'player' ? '#5ef2d6' : FACTION_COLORS[l.faction].css;
      ctx.beginPath();
      ctx.arc(p.x, p.y, l.id === this.engine.selectedLegionId ? 4 : 2.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // 当前相机中心框
    const cp = toMini(this.engine.camTarget.x, this.engine.camTarget.z);
    const boxSize = Math.max(14, Math.min(68, this.engine.camDistance * 0.45));
    ctx.strokeStyle = 'rgba(255, 224, 130, 0.9)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(cp.x - boxSize / 2, cp.y - boxSize / 2, boxSize, boxSize);
  }
}
