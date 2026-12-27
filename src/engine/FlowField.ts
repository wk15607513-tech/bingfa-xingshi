// ============================================================================
// 流场寻路引擎 (Dijkstra Integration Field + Smoothed Vector Flow Field)
// 支持多支百人以上军团丝滑绕开悬崖、抢占关隘/渡口、严冬踏冰奇袭与多角度合围
// ============================================================================

import { GAME_CONFIG, WeatherType } from '../types/game';
import { TerrainSystem } from './TerrainGenerator';

interface CachedFlow {
  key: string;
  vx: Float32Array;
  vz: Float32Array;
  createdAt: number;
}

export class FlowFieldSystem {
  private readonly res = 64; // 64x64 导航流场，兼顾高精度与毫秒级计算
  private readonly worldSize = GAME_CONFIG.worldSize;
  private cache = new Map<string, CachedFlow>();

  public clearCache(): void {
    this.cache.clear();
  }

  private worldToNav(w: number): number {
    return Math.max(0, Math.min(this.res - 1, Math.round(((w / this.worldSize) + 0.5) * (this.res - 1))));
  }

  private navToWorld(n: number): number {
    return (n / (this.res - 1) - 0.5) * this.worldSize;
  }

  /** 获取从当前位置朝向目标点的平滑流场方向向量 */
  public sampleDirection(
    fromX: number,
    fromZ: number,
    targetX: number,
    targetZ: number,
    terrain: TerrainSystem,
    weather: WeatherType,
    isCavalry: boolean
  ): { dx: number; dz: number } {
    const tgx = this.worldToNav(targetX);
    const tgz = this.worldToNav(targetZ);
    const key = `${tgx}_${tgz}_${weather}_${isCavalry ? 1 : 0}`;

    let flow = this.cache.get(key);
    if (!flow) {
      flow = this.buildFlowField(tgx, tgz, terrain, weather, isCavalry);
      if (this.cache.size > 24) {
        const oldestKey = this.cache.keys().next().value;
        if (oldestKey) this.cache.delete(oldestKey);
      }
      this.cache.set(key, flow);
    }

    const fx = this.worldToNav(fromX);
    const fz = this.worldToNav(fromZ);
    const idx = fz * this.res + fx;
    const dx = flow.vx[idx];
    const dz = flow.vz[idx];
    if (dx === 0 && dz === 0) {
      const rawX = targetX - fromX;
      const rawZ = targetZ - fromZ;
      const len = Math.hypot(rawX, rawZ) || 1;
      return { dx: rawX / len, dz: rawZ / len };
    }
    return { dx, dz };
  }

  private buildFlowField(
    goalX: number,
    goalZ: number,
    terrain: TerrainSystem,
    weather: WeatherType,
    isCavalry: boolean
  ): CachedFlow {
    const N = this.res;
    const size = N * N;
    const dist = new Float32Array(size).fill(1e9);
    const costGrid = new Float32Array(size);

    for (let gz = 0; gz < N; gz++) {
      for (let gx = 0; gx < N; gx++) {
        const wx = this.navToWorld(gx);
        const wz = this.navToWorld(gz);
        const biome = terrain.getBiomeAt(wx, wz);
        costGrid[gz * N + gx] = terrain.getMovementCost(biome, weather, isCavalry);
      }
    }

    // 若目标点落在不可通行地形上，则开放其代价允许部队贴近边缘
    const goalIdx = goalZ * N + goalX;
    if (costGrid[goalIdx] > 50) costGrid[goalIdx] = 2.0;

    // 最小堆 Dijkstra 生成 Integration Field
    const heapIdx: number[] = [goalIdx];
    const heapDist: number[] = [0];
    dist[goalIdx] = 0;

    const dirs = [
      [-1, 0, 1],
      [1, 0, 1],
      [0, -1, 1],
      [0, 1, 1],
      [-1, -1, 1.414],
      [1, -1, 1.414],
      [-1, 1, 1.414],
      [1, 1, 1.414],
    ];

    const pushHeap = (idx: number, d: number) => {
      heapIdx.push(idx);
      heapDist.push(d);
      let i = heapIdx.length - 1;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (heapDist[p] <= heapDist[i]) break;
        [heapIdx[p], heapIdx[i]] = [heapIdx[i], heapIdx[p]];
        [heapDist[p], heapDist[i]] = [heapDist[i], heapDist[p]];
        i = p;
      }
    };

    const popHeap = (): [number, number] => {
      const topI = heapIdx[0];
      const topD = heapDist[0];
      const lastI = heapIdx.pop()!;
      const lastD = heapDist.pop()!;
      if (heapIdx.length > 0) {
        heapIdx[0] = lastI;
        heapDist[0] = lastD;
        let i = 0;
        const n = heapIdx.length;
        while (true) {
          let smallest = i;
          const l = i * 2 + 1;
          const r = i * 2 + 2;
          if (l < n && heapDist[l] < heapDist[smallest]) smallest = l;
          if (r < n && heapDist[r] < heapDist[smallest]) smallest = r;
          if (smallest === i) break;
          [heapIdx[i], heapIdx[smallest]] = [heapIdx[smallest], heapIdx[i]];
          [heapDist[i], heapDist[smallest]] = [heapDist[smallest], heapDist[i]];
          i = smallest;
        }
      }
      return [topI, topD];
    };

    while (heapIdx.length > 0) {
      const [cur, curD] = popHeap();
      if (curD > dist[cur]) continue;
      const cx = cur % N;
      const cz = (cur - cx) / N;

      for (const [ox, oz, stepLen] of dirs) {
        const nx = cx + ox;
        const nz = cz + oz;
        if (nx < 0 || nx >= N || nz < 0 || nz >= N) continue;
        const nIdx = nz * N + nx;
        const c = costGrid[nIdx];
        if (c > 200) continue;
        const nd = curD + c * stepLen;
        if (nd < dist[nIdx]) {
          dist[nIdx] = nd;
          pushHeap(nIdx, nd);
        }
      }
    }

    // 计算平滑梯度向量场
    const vx = new Float32Array(size);
    const vz = new Float32Array(size);
    for (let gz = 0; gz < N; gz++) {
      for (let gx = 0; gx < N; gx++) {
        const idx = gz * N + gx;
        let bestD = dist[idx];
        let bx = 0;
        let bz = 0;
        for (const [ox, oz] of dirs) {
          const nx = gx + ox;
          const nz = gz + oz;
          if (nx < 0 || nx >= N || nz < 0 || nz >= N) continue;
          const nd = dist[nz * N + nx];
          if (nd < bestD) {
            bestD = nd;
            bx = ox;
            bz = oz;
          }
        }
        const len = Math.hypot(bx, bz);
        if (len > 0) {
          vx[idx] = bx / len;
          vz[idx] = bz / len;
        }
      }
    }

    return {
      key: `${goalX}_${goalZ}_${weather}_${isCavalry ? 1 : 0}`,
      vx,
      vz,
      createdAt: performance.now(),
    };
  }
}
