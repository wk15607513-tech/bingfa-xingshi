// ============================================================================
// 三层战争迷雾系统 (未探索暗霭 / 已探索灰雾 / 实时亮区)
// 支持核心主战区 GPU 纹理 + 类 Minecraft 无限外围区块动态视野判定（绝不边界错误钳制！）
// ============================================================================

import * as THREE from 'three';
import { City, GAME_CONFIG, Legion, WeatherType } from '../types/game';
import { TerrainSystem } from './TerrainGenerator';

interface VisionCircle {
  x: number;
  z: number;
  r: number;
}

export class FogOfWarSystem {
  public readonly res = GAME_CONFIG.fogRes;
  public readonly worldSize = GAME_CONFIG.worldSize;
  public readonly halfSize = GAME_CONFIG.worldSize * 0.5;
  /** R = explored (0..255), G = currentlyVisible (0..255), B = scoutPulse, A = 255 */
  public readonly data: Uint8Array;
  public readonly texture: THREE.DataTexture;

  /** 用于支持无限世界外围区块的动态实时视野圈与历史探索记录 */
  private liveCircles: VisionCircle[] = [];
  private exploredOuterCells = new Set<string>();

  constructor() {
    this.data = new Uint8Array(this.res * this.res * 4);
    this.reset();
    this.texture = new THREE.DataTexture(this.data, this.res, this.res, THREE.RGBAFormat);
    this.texture.magFilter = THREE.LinearFilter;
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.wrapS = THREE.ClampToEdgeWrapping;
    this.texture.wrapT = THREE.ClampToEdgeWrapping;
    this.texture.needsUpdate = true;
  }

  public reset(): void {
    for (let i = 0; i < this.res * this.res; i++) {
      this.data[i * 4] = 0;
      this.data[i * 4 + 1] = 0;
      this.data[i * 4 + 2] = 0;
      this.data[i * 4 + 3] = 255;
    }
    this.liveCircles = [];
    this.exploredOuterCells.clear();
    if (this.texture) this.texture.needsUpdate = true;
  }

  public revealAll(): void {
    for (let i = 0; i < this.res * this.res; i++) {
      this.data[i * 4] = 255;
      this.data[i * 4 + 1] = 255;
    }
    this.texture.needsUpdate = true;
  }

  public update(
    legions: Legion[],
    cities: City[],
    terrain: TerrainSystem,
    weather: WeatherType,
    scoutVisionTechBonus: number,
    debugRevealAll = false
  ): void {
    const N = this.res;
    this.liveCircles = [];

    if (debugRevealAll) {
      this.revealAll();
      return;
    }

    for (let i = 0; i < N * N; i++) {
      const curG = this.data[i * 4 + 1];
      this.data[i * 4 + 1] = curG > 14 ? curG - 14 : 0;
      const curB = this.data[i * 4 + 2];
      this.data[i * 4 + 2] = curB > 8 ? curB - 8 : 0;
    }

    const weatherMult = weather === 'fog' ? 0.55 : weather === 'rain' ? 0.82 : 1.0;

    for (const city of cities) {
      if (city.faction !== 'player') continue;
      const radiusWorld = (24 + city.wallLevel * 2.5) * weatherMult;
      this.liveCircles.push({ x: city.x, z: city.z, r: radiusWorld });
      this.stampCircle(city.x, city.z, radiusWorld, false);
      this.markOuterExplored(city.x, city.z, radiusWorld);
    }

    for (const legion of legions) {
      if (legion.faction !== 'player' || legion.soldiers <= 0) continue;
      const inCore = Math.abs(legion.x) <= this.halfSize && Math.abs(legion.z) <= this.halfSize;
      const biome = inCore ? terrain.getBiomeAt(legion.x, legion.z) : 'plain';
      const elevationMult = biome === 'plateau' ? 1.3 : biome === 'pass' ? 1.18 : 1.0;
      const isScout = legion.unitClass === 'scout';
      const baseWorldRadius = legion.visionLi * 1.9 + (isScout ? scoutVisionTechBonus * 4.5 : 0);
      const effWeather = isScout && weather === 'fog' ? 0.82 : weatherMult;
      const finalRadius = baseWorldRadius * elevationMult * effWeather;

      this.liveCircles.push({ x: legion.x, z: legion.z, r: finalRadius });
      this.stampCircle(legion.x, legion.z, finalRadius, isScout);
      this.markOuterExplored(legion.x, legion.z, finalRadius);
    }

    this.texture.needsUpdate = true;
  }

  private markOuterExplored(wx: number, wz: number, r: number): void {
    if (Math.abs(wx) < this.halfSize - r && Math.abs(wz) < this.halfSize - r) return;
    const cellSize = 18;
    const minX = Math.floor((wx - r) / cellSize);
    const maxX = Math.floor((wx + r) / cellSize);
    const minZ = Math.floor((wz - r) / cellSize);
    const maxZ = Math.floor((wz + r) / cellSize);
    for (let cz = minZ; cz <= maxZ; cz++) {
      for (let cx = minX; cx <= maxX; cx++) {
        this.exploredOuterCells.add(`${cx}_${cz}`);
      }
    }
  }

  private stampCircle(wx: number, wz: number, worldRadius: number, isScout: boolean): void {
    const N = this.res;
    const cx = ((wx / this.worldSize) + 0.5) * (N - 1);
    const cz = ((wz / this.worldSize) + 0.5) * (N - 1);
    const rGrid = (worldRadius / this.worldSize) * N;
    const rOuter = rGrid + 2.5;
    if (cx + rOuter < 0 || cx - rOuter >= N || cz + rOuter < 0 || cz - rOuter >= N) return;

    const minX = Math.max(0, Math.floor(cx - rOuter));
    const maxX = Math.min(N - 1, Math.ceil(cx + rOuter));
    const minZ = Math.max(0, Math.floor(cz - rOuter));
    const maxZ = Math.min(N - 1, Math.ceil(cz + rOuter));

    for (let gz = minZ; gz <= maxZ; gz++) {
      for (let gx = minX; gx <= maxX; gx++) {
        const dist = Math.hypot(gx - cx, gz - cz);
        if (dist > rOuter) continue;
        const soft = dist <= rGrid ? 1 : Math.max(0, 1 - (dist - rGrid) / 2.5);
        const val = Math.round(soft * 255);
        const idx = (gz * N + gx) * 4;
        if (val > this.data[idx]) this.data[idx] = val;
        if (val > this.data[idx + 1]) this.data[idx + 1] = val;
        if (isScout && val > this.data[idx + 2]) this.data[idx + 2] = val;
      }
    }
  }

  /** 查询任意世界坐标（含无限边疆区块）的迷雾状态：0=未探暗霭, 1=已探灰雾, 2=实时亮区 */
  public getVisibilityState(wx: number, wz: number): 0 | 1 | 2 {
    // 核心区块内查高精度 GPU 纹理
    if (Math.abs(wx) <= this.halfSize && Math.abs(wz) <= this.halfSize) {
      const N = this.res;
      const gx = Math.max(0, Math.min(N - 1, Math.round(((wx / this.worldSize) + 0.5) * (N - 1))));
      const gz = Math.max(0, Math.min(N - 1, Math.round(((wz / this.worldSize) + 0.5) * (N - 1))));
      const idx = (gz * N + gx) * 4;
      if (this.data[idx + 1] > 110) return 2;
      if (this.data[idx] > 90) return 1;
      return 0;
    }

    // 无限外围区块：按实时视野半径与历史探索单元精准判定
    for (const c of this.liveCircles) {
      if (Math.hypot(wx - c.x, wz - c.z) <= c.r) return 2;
    }
    const cellKey = `${Math.floor(wx / 18)}_${Math.floor(wz / 18)}`;
    if (this.exploredOuterCells.has(cellKey)) return 1;
    return 0;
  }

  public getExploredPercent(): number {
    let count = 0;
    const total = this.res * this.res;
    for (let i = 0; i < total; i++) {
      if (this.data[i * 4] > 90) count++;
    }
    return Math.round((count / total) * 100);
  }
}
