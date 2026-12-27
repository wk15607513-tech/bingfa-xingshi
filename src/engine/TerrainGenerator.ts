// ============================================================================
// 四层程序化地形生成管线 (类 Minecraft 种子 + 水文侵蚀 + 经典战役地貌锚点 + 动态天时)
// 渲染风格：东方青绿水墨山水沙盘 + 无缝远景古风舆图着色器 + 三层迷雾采样
// ============================================================================

import * as THREE from 'three';
import { GAME_CONFIG, Landmark, TerrainBiome, WeatherType } from '../types/game';
import { textureFactory } from './ProceduralTextureFactory';

/** 确定性伪随机数 (Mulberry32) */
export function createPRNG(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 2D 梯度值噪声 + 分形布朗运动 (FBM) */
class Noise2D {
  private perm = new Uint8Array(512);

  constructor(seed: number) {
    const rng = createPRNG(seed);
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = p[i];
      p[i] = p[j];
      p[j] = tmp;
    }
    for (let i = 0; i < 512; i++) this.perm[i] = p[i & 255];
  }

  private fade(t: number): number {
    return t * t * t * (t * (t * 6 - 15) + 10);
  }

  private lerp(a: number, b: number, t: number): number {
    return a + t * (b - a);
  }

  private grad(hash: number, x: number, y: number): number {
    const h = hash & 7;
    const u = h < 4 ? x : y;
    const v = h < 4 ? y : x;
    return ((h & 1) ? -u : u) + ((h & 2) ? -2 * v : 2 * v);
  }

  public sample(x: number, y: number): number {
    const X = Math.floor(x) & 255;
    const Y = Math.floor(y) & 255;
    const xf = x - Math.floor(x);
    const yf = y - Math.floor(y);
    const u = this.fade(xf);
    const v = this.fade(yf);

    const aa = this.perm[this.perm[X] + Y];
    const ab = this.perm[this.perm[X] + Y + 1];
    const ba = this.perm[this.perm[X + 1] + Y];
    const bb = this.perm[this.perm[X + 1] + Y + 1];

    const x1 = this.lerp(this.grad(aa, xf, yf), this.grad(ba, xf - 1, yf), u);
    const x2 = this.lerp(this.grad(ab, xf, yf - 1), this.grad(bb, xf - 1, yf - 1), u);
    return this.lerp(x1, x2, v) * 0.5;
  }

  public fbm(x: number, y: number, octaves = 5, lacunarity = 2.05, gain = 0.48): number {
    let sum = 0;
    let amp = 1;
    let freq = 1;
    let norm = 0;
    for (let i = 0; i < octaves; i++) {
      sum += this.sample(x * freq, y * freq) * amp;
      norm += amp;
      amp *= gain;
      freq *= lacunarity;
    }
    return sum / norm;
  }

  public ridged(x: number, y: number, octaves = 4): number {
    let sum = 0;
    let amp = 0.55;
    let freq = 1;
    for (let i = 0; i < octaves; i++) {
      const n = 1 - Math.abs(this.sample(x * freq, y * freq));
      sum += n * n * amp;
      amp *= 0.5;
      freq *= 2.1;
    }
    return sum;
  }
}

export interface TerrainUniforms {
  uFogTex: { value: THREE.DataTexture };
  uWeatherWinter: { value: number };
  uWeatherRain: { value: number };
  uStrategicBlend: { value: number };
  uTime: { value: number };
  uWorldSize: { value: number };
}

export class TerrainSystem {
  public readonly worldSize = GAME_CONFIG.worldSize;
  public readonly halfSize = GAME_CONFIG.worldSize / 2;
  public readonly res = GAME_CONFIG.gridRes;
  public seed = 202608;
  public readonly waterLevel = 1.65;

  public heights: Float32Array;
  public biomes: TerrainBiome[];
  public moisture: Float32Array;
  public forestMask: Float32Array;
  public landmarks: Landmark[] = [];
  public treePositions: Array<{ x: number; y: number; z: number; scale: number; rot: number; tint: number }> = [];

  public terrainMesh: THREE.Mesh | null = null;
  public waterMesh: THREE.Mesh | null = null;
  public uniforms: TerrainUniforms;
  public waterUniforms: {
    uTime: { value: number };
    uFrozen: { value: number };
    uFogTex: { value: THREE.DataTexture };
    uWorldSize: { value: number };
  };

  constructor(fogTexture: THREE.DataTexture) {
    this.heights = new Float32Array(this.res * this.res);
    this.biomes = new Array<TerrainBiome>(this.res * this.res).fill('plain');
    this.moisture = new Float32Array(this.res * this.res);
    this.forestMask = new Float32Array(this.res * this.res);

    this.uniforms = {
      uFogTex: { value: fogTexture },
      uWeatherWinter: { value: 0 },
      uWeatherRain: { value: 0 },
      uStrategicBlend: { value: 0 },
      uTime: { value: 0 },
      uWorldSize: { value: this.worldSize },
    };

    this.waterUniforms = {
      uTime: { value: 0 },
      uFrozen: { value: 0 },
      uFogTex: { value: fogTexture },
      uWorldSize: { value: this.worldSize },
    };
  }

  /** 执行四层程序化生成管线 */
  public generate(seed: number): void {
    this.seed = seed;
    const N = this.res;
    const rng = createPRNG(seed);
    const noiseA = new Noise2D(seed ^ 0x9e3779b9);
    const noiseB = new Noise2D(seed ^ 0x517cc1b7);
    const noiseF = new Noise2D(seed ^ 0x2c1b3c6d);

    this.landmarks = [];
    this.treePositions = [];

    // 随机战役地貌特征偏移（保证每次换 Seed 都有全新格局且必然存在关隘、渡口、高原、盆地、密林）
    const riverAngle = (rng() - 0.5) * 0.55;
    const riverShift = (rng() - 0.5) * 18;
    const mountainRidgeAngle = riverAngle + (rng() > 0.5 ? 0.65 : -0.65);
    const mountainShift = (rng() - 0.5) * 16;

    const passX = -8 + (rng() - 0.5) * 28;
    const passZ = -18 + (rng() - 0.5) * 26;
    const ford1X = 16 + (rng() - 0.5) * 24;
    const ford1Z = 14 + (rng() - 0.5) * 20;
    const basinX = -48 + (rng() - 0.5) * 14;
    const basinZ = 42 + (rng() - 0.5) * 14;
    const plateauX = 36 + (rng() - 0.5) * 18;
    const plateauZ = -42 + (rng() - 0.5) * 16;
    const forestX = -6 + (rng() - 0.5) * 24;
    const forestZ = 34 + (rng() - 0.5) * 18;

    // ------------------------------------------------------------------
    // Layer 1: 宏观板块层（高原、盆地、山脉、大江水系、平原）
    // ------------------------------------------------------------------
    for (let gz = 0; gz < N; gz++) {
      for (let gx = 0; gx < N; gx++) {
        const idx = gz * N + gx;
        const wx = this.gridToWorld(gx);
        const wz = this.gridToWorld(gz);
        const nx = (gx / (N - 1)) * 2 - 1;
        const nz = (gz / (N - 1)) * 2 - 1;

        // 基础大陆起伏
        let h = 4.2 + noiseA.fbm(nx * 2.4 + 3.1, nz * 2.4 - 1.7, 5) * 7.2;

        // 东北/西北高原抬升
        const distPlateau = Math.hypot(wx - plateauX, wz - plateauZ);
        if (distPlateau < 56) {
          const t = Math.cos((distPlateau / 56) * (Math.PI * 0.5));
          h += t * t * 7.8;
        }

        // 关中盆地凹陷 + 四塞环山
        const distBasin = Math.hypot(wx - basinX, wz - basinZ);
        if (distBasin < 44) {
          const t = 1 - distBasin / 44;
          h = h * (1 - t * 0.55) + 3.6 * (t * 0.55);
        } else if (distBasin < 62) {
          const rim = Math.sin(((distBasin - 44) / 18) * Math.PI);
          h += rim * 5.2;
        }

        // 连绵山脊（带天然隘口切槽）
        const rx = wx * Math.cos(mountainRidgeAngle) - wz * Math.sin(mountainRidgeAngle);
        const rz = wx * Math.sin(mountainRidgeAngle) + wz * Math.cos(mountainRidgeAngle);
        const ridgeCurve = Math.sin(rz * 0.032 + seed * 0.01) * 14 + mountainShift;
        const distRidge = Math.abs(rx - ridgeCurve);
        if (distRidge < 24) {
          const rt = Math.cos((distRidge / 24) * (Math.PI * 0.5));
          const ridgedNoise = noiseB.ridged(nx * 4.5, nz * 4.5, 3);
          h += rt * rt * (9.5 + ridgedNoise * 8.5);
        }

        // 大江主河道（蜿蜒穿过沙盘中部偏东/偏南）
        const rivX = wx * Math.cos(riverAngle) - wz * Math.sin(riverAngle);
        const rivZ = wx * Math.sin(riverAngle) + wz * Math.cos(riverAngle);
        const riverCurve = Math.sin(rivX * 0.028 + 1.2) * 18 + Math.cos(rivX * 0.013) * 9 + riverShift;
        const distRiver = Math.abs(rivZ - riverCurve);
        if (distRiver < 16) {
          const t = Math.cos((distRiver / 16) * (Math.PI * 0.5));
          h -= t * t * 9.8;
        }

        // 边界自然山海收口
        const edge = Math.max(Math.abs(nx), Math.abs(nz));
        if (edge > 0.88) {
          h += ((edge - 0.88) / 0.12) * 5.5;
        }

        this.heights[idx] = Math.max(-1.8, Math.min(23, h));
        this.moisture[idx] = Math.max(
          0,
          Math.min(1, 0.45 + noiseF.fbm(nx * 3.1, nz * 3.1, 3) * 0.65 + (distRiver < 22 ? 0.35 : 0))
        );
      }
    }

    // ------------------------------------------------------------------
    // Layer 2: 粒子水文侵蚀层 (Hydraulic Erosion) —— 形成自然河谷与冲积扇
    // ------------------------------------------------------------------
    this.runHydraulicErosion(2200, rng);

    // 轻度平滑消除毛刺（杜绝碎坑）
    this.smoothHeights(1);

    // ------------------------------------------------------------------
    // Layer 3: 战役地貌锚点层（雕琢函谷关峡谷隘口、大江渡口、密林伏击区、平缓城基）
    // ------------------------------------------------------------------
    // 1) 找到河道上最靠近中心偏东的渡口点
    let bestFordX = ford1X;
    let bestFordZ = ford1Z;
    let minWaterDist = Infinity;
    for (let gz = 24; gz < N - 24; gz += 2) {
      for (let gx = 24; gx < N - 24; gx += 2) {
        const h = this.heights[gz * N + gx];
        if (h < this.waterLevel) {
          const wx = this.gridToWorld(gx);
          const wz = this.gridToWorld(gz);
          const d = Math.hypot(wx - ford1X, wz - ford1Z);
          if (d < minWaterDist) {
            minWaterDist = d;
            bestFordX = wx;
            bestFordZ = wz;
          }
        }
      }
    }
    // 雕琢渡口浅滩（略高于深水、略低于水面或浅水涉渡）
    this.sculptDisc(bestFordX, bestFordZ, 12, this.waterLevel - 0.15, 0.85);

    // 2) 雕琢“函谷关”咽喉峡谷关隘：中间开阔通行谷道，两侧高耸险峰
    this.sculptPass(passX, passZ, 15, 4.8);

    // 2.5) 确保“伏龙密林”稳居干燥高地缓坡（绝不落入大江深水中！）
    const safeForestX = basinX + 34;
    const safeForestZ = basinZ - 4;
    this.sculptDisc(safeForestX, safeForestZ, 22, 5.4, 0.88);

    // 3) 雕琢“虎头高地”战略制高平台（坡度可登、视野广阔）
    this.sculptDisc(plateauX, plateauZ, 18, 11.2, 0.72);

    // 4) 确保玩家主城与敌军核心城址平坦可建
    const cityAnchors = [
      { x: basinX, z: basinZ, h: 4.1 },           // 玩家咸阳主城（关中盆地）
      { x: 64, z: -58, h: 5.4 },                  // 魏国大梁城
      { x: 58, z: 54, h: 4.5 },                   // 楚国寿春城
      { x: -64, z: -56, h: 6.2 },                 // 赵国邯郸城
    ];
    for (const ca of cityAnchors) {
      this.sculptDisc(ca.x, ca.z, 17, ca.h, 0.9);
    }

    // ------------------------------------------------------------------
    // 生物群系分类 + 密林生成
    // ------------------------------------------------------------------
    for (let gz = 0; gz < N; gz++) {
      for (let gx = 0; gx < N; gx++) {
        const idx = gz * N + gx;
        const h = this.heights[idx];
        const wx = this.gridToWorld(gx);
        const wz = this.gridToWorld(gz);
        const slope = this.computeGridSlope(gx, gz);

        const distFord = Math.hypot(wx - bestFordX, wz - bestFordZ);
        const distPass = Math.hypot(wx - passX, wz - passZ);
        const distBasin = Math.hypot(wx - basinX, wz - basinZ);
        const distForestAnchor = Math.hypot(wx - safeForestX, wz - safeForestZ);

        let biome: TerrainBiome = 'plain';
        let forestVal = 0;

        if (distFord < 11.5 && h < this.waterLevel + 1.1) {
          biome = 'ford';
        } else if (h < this.waterLevel) {
          biome = 'water';
        } else if (distPass < 10.5 && h < 9.5) {
          biome = 'pass';
        } else if (h > 13.8 || slope > 0.78) {
          biome = 'mountain';
        } else if (h > 8.6) {
          biome = 'plateau';
        } else {
          // 检测密林：主伏击密林锚点（干燥陆地） + 噪声自然林区（避开城址和关隘）
          const nearCity = cityAnchors.some((c) => Math.hypot(wx - c.x, wz - c.z) < 18);
          const fn = noiseF.fbm(wx * 0.032 + 4, wz * 0.032 - 2, 3);
          if (!nearCity && h > this.waterLevel + 1.0 && (distForestAnchor < 20 || (fn > 0.14 && this.moisture[idx] > 0.42 && h < 8.4))) {
            biome = 'forest';
            forestVal = 1;
          } else if (distBasin < 36 && h < 6.4) {
            biome = 'basin';
          } else {
            biome = 'plain';
          }
        }

        this.biomes[idx] = biome;
        this.forestMask[idx] = forestVal;

        // 散布浓密水墨松柏密林树群（伏龙密林核心区高密度覆盖，真正呈现幽深林海！）
        const nearLandmarkStruct =
          Math.hypot(wx - passX, wz - passZ) < 15 || Math.hypot(wx - bestFordX, wz - bestFordZ) < 14;
        const density = distForestAnchor < 20 ? 0.62 : 0.34;
        if (biome === 'forest' && !nearLandmarkStruct && rng() < density) {
          const jx = wx + (rng() - 0.5) * 1.6;
          const jz = wz + (rng() - 0.5) * 1.6;
          const jy = this.getHeightAt(jx, jz);
          if (jy > this.waterLevel + 0.8) {
            this.treePositions.push({
              x: jx,
              y: jy,
              z: jz,
              scale: 0.85 + rng() * 0.75,
              rot: rng() * Math.PI * 2,
              tint: rng(),
            });
          }
        }
      }
    }

    // 注册战略地标
    this.landmarks = [
      {
        id: 'lm_pass',
        name: '函谷险隘',
        kind: 'pass',
        x: passX,
        z: passZ,
        radius: 11,
        description: '一夫当关万夫莫开，扼守中原东西咽喉，守军防御+25%。',
      },
      {
        id: 'lm_ford',
        name: '赤壁古渡',
        kind: 'ford',
        x: bestFordX,
        z: bestFordZ,
        radius: 12,
        description: '大江浅滩渡口：涉水移速骤降且受击+30%；严冬冰封后全江皆可奇袭。',
      },
      {
        id: 'lm_plateau',
        name: '虎头高地',
        kind: 'plateau',
        x: plateauX,
        z: plateauZ,
        radius: 18,
        description: '制高高原：视野+30%，高打低伤害+20%，上坡耗粮加倍。',
      },
      {
        id: 'lm_forest',
        name: '伏龙密林',
        kind: 'forest',
        x: safeForestX,
        z: safeForestZ,
        radius: 20,
        description: '天然伏击林海：步弓入林隐匿（非斥候不可见），首击+50%且震慑20%士气；骑兵冲锋失效。',
      },
      {
        id: 'lm_basin',
        name: '关中沃盆',
        kind: 'basin',
        x: basinX - 24,
        z: basinZ + 22,
        radius: 26,
        description: '天府粮仓盆地：农产丰饶，外围险要易守，但四周高地失守易被合围断粮。',
      },
    ];
  }

  /** 粒子水文侵蚀模拟（冲刷河谷与冲积扇） */
  private runHydraulicErosion(droplets: number, rng: () => number): void {
    const N = this.res;
    const inertia = 0.25;
    const sedimentCapacityFactor = 3.2;
    const minSedimentCapacity = 0.01;
    const erodeSpeed = 0.26;
    const depositSpeed = 0.28;
    const evaporateSpeed = 0.025;
    const gravity = 4.0;
    const maxSteps = 32;

    for (let d = 0; d < droplets; d++) {
      let posX = 4 + rng() * (N - 9);
      let posY = 4 + rng() * (N - 9);
      let dirX = 0;
      let dirY = 0;
      let speed = 1;
      let water = 1;
      let sediment = 0;

      for (let step = 0; step < maxSteps; step++) {
        const cellX = Math.floor(posX);
        const cellY = Math.floor(posY);
        if (cellX < 2 || cellX >= N - 3 || cellY < 2 || cellY >= N - 3) break;

        const u = posX - cellX;
        const v = posY - cellY;
        const idx = cellY * N + cellX;
        const hNW = this.heights[idx];
        const hNE = this.heights[idx + 1];
        const hSW = this.heights[idx + N];
        const hSE = this.heights[idx + N + 1];

        const gradX = (hNE - hNW) * (1 - v) + (hSE - hSW) * v;
        const gradY = (hSW - hNW) * (1 - u) + (hSE - hNE) * u;
        const height =
          hNW * (1 - u) * (1 - v) + hNE * u * (1 - v) + hSW * (1 - u) * v + hSE * u * v;

        dirX = dirX * inertia - gradX * (1 - inertia);
        dirY = dirY * inertia - gradY * (1 - inertia);
        const len = Math.hypot(dirX, dirY);
        if (len < 1e-5) break;
        dirX /= len;
        dirY /= len;

        posX += dirX;
        posY += dirY;
        if (posX < 2 || posX >= N - 3 || posY < 2 || posY >= N - 3) break;

        const nCellX = Math.floor(posX);
        const nCellY = Math.floor(posY);
        const nu = posX - nCellX;
        const nv = posY - nCellY;
        const nIdx = nCellY * N + nCellX;
        const newHeight =
          this.heights[nIdx] * (1 - nu) * (1 - nv) +
          this.heights[nIdx + 1] * nu * (1 - nv) +
          this.heights[nIdx + N] * (1 - nu) * nv +
          this.heights[nIdx + N + 1] * nu * nv;

        const deltaH = newHeight - height;
        const capacity = Math.max(-deltaH * speed * water * sedimentCapacityFactor, minSedimentCapacity);

        if (sediment > capacity || deltaH > 0) {
          const amountToDeposit =
            deltaH > 0 ? Math.min(deltaH, sediment) : (sediment - capacity) * depositSpeed;
          sediment -= amountToDeposit;
          this.heights[idx] += amountToDeposit * (1 - u) * (1 - v);
          this.heights[idx + 1] += amountToDeposit * u * (1 - v);
          this.heights[idx + N] += amountToDeposit * (1 - u) * v;
          this.heights[idx + N + 1] += amountToDeposit * u * v;
        } else {
          const amountToErode = Math.min((capacity - sediment) * erodeSpeed, -deltaH);
          this.heights[idx] -= amountToErode * (1 - u) * (1 - v);
          this.heights[idx + 1] -= amountToErode * u * (1 - v);
          this.heights[idx + N] -= amountToErode * (1 - u) * v;
          this.heights[idx + N + 1] -= amountToErode * u * v;
          sediment += amountToErode;
        }

        speed = Math.sqrt(Math.max(0.05, speed * speed + Math.max(-deltaH, 0) * gravity));
        water *= 1 - evaporateSpeed;
      }
    }
  }

  private smoothHeights(passes: number): void {
    const N = this.res;
    const tmp = new Float32Array(this.heights.length);
    for (let p = 0; p < passes; p++) {
      for (let gz = 1; gz < N - 1; gz++) {
        for (let gx = 1; gx < N - 1; gx++) {
          const idx = gz * N + gx;
          tmp[idx] =
            (this.heights[idx] * 4 +
              this.heights[idx - 1] +
              this.heights[idx + 1] +
              this.heights[idx - N] +
              this.heights[idx + N]) /
            8;
        }
      }
      for (let gz = 1; gz < N - 1; gz++) {
        for (let gx = 1; gx < N - 1; gx++) {
          const idx = gz * N + gx;
          this.heights[idx] = tmp[idx];
        }
      }
    }
  }

  private sculptDisc(cx: number, cz: number, radius: number, targetH: number, strength: number): void {
    const N = this.res;
    for (let gz = 0; gz < N; gz++) {
      for (let gx = 0; gx < N; gx++) {
        const wx = this.gridToWorld(gx);
        const wz = this.gridToWorld(gz);
        const d = Math.hypot(wx - cx, wz - cz);
        if (d < radius) {
          const t = Math.cos((d / radius) * (Math.PI * 0.5));
          const w = t * t * strength;
          const idx = gz * N + gx;
          this.heights[idx] = this.heights[idx] * (1 - w) + targetH * w;
        }
      }
    }
  }

  private sculptPass(cx: number, cz: number, radius: number, floorH: number): void {
    const N = this.res;
    for (let gz = 0; gz < N; gz++) {
      for (let gx = 0; gx < N; gx++) {
        const wx = this.gridToWorld(gx);
        const wz = this.gridToWorld(gz);
        const dx = wx - cx;
        const dz = wz - cz;
        const d = Math.hypot(dx, dz);
        const idx = gz * N + gx;
        if (d < radius * 0.65) {
          // 峡谷通道压平
          const t = 1 - d / (radius * 0.65);
          this.heights[idx] = this.heights[idx] * (1 - t * 0.85) + floorH * (t * 0.85);
        } else if (d < radius * 1.45 && Math.abs(dz) > Math.abs(dx) * 0.55) {
          // 两侧崖壁抬升形成险隘
          const rim = Math.sin(((d - radius * 0.65) / (radius * 0.8)) * Math.PI);
          this.heights[idx] = Math.max(this.heights[idx], floorH + rim * 10.5);
        }
      }
    }
  }

  /** 构建青绿水墨山水 3D 地形 Mesh + 河流/冰封水体 Mesh */
  public buildMeshes(): { terrain: THREE.Mesh; water: THREE.Mesh } {
    const N = this.res;
    const geom = new THREE.PlaneGeometry(this.worldSize, this.worldSize, N - 1, N - 1);
    geom.rotateX(-Math.PI / 2);

    const pos = geom.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const biomeColor = new THREE.Color();

    for (let gz = 0; gz < N; gz++) {
      for (let gx = 0; gx < N; gx++) {
        const idx = gz * N + gx;
        const h = this.heights[idx];
        pos.setY(idx, h);

        const biome = this.biomes[idx];
        const slope = this.computeGridSlope(gx, gz);

        // 写实自然大地与秦岭青绿山水色板（高对比低发白，突出兵马俑与城防立体感）
        if (biome === 'water') {
          biomeColor.setRGB(0.09, 0.17, 0.20);
        } else if (biome === 'ford') {
          biomeColor.setRGB(0.42, 0.36, 0.25);
        } else if (biome === 'basin') {
          biomeColor.setRGB(0.24, 0.35, 0.17);
        } else if (biome === 'forest') {
          biomeColor.setRGB(0.12, 0.24, 0.16);
        } else if (biome === 'pass') {
          biomeColor.setRGB(0.38, 0.33, 0.26);
        } else if (biome === 'plateau') {
          biomeColor.setRGB(0.41, 0.35, 0.25);
        } else if (biome === 'mountain') {
          biomeColor.setRGB(0.23, 0.27, 0.26);
        } else {
          biomeColor.setRGB(0.30, 0.36, 0.21);
        }

        // 陡坡露岩 + 海拔层次
        if (slope > 0.32 && biome !== 'water') {
          const rockFactor = Math.min(0.65, (slope - 0.32) * 1.4);
          biomeColor.lerp(new THREE.Color(0.29, 0.27, 0.24), rockFactor);
        }
        if (h > 15.5) {
          biomeColor.lerp(new THREE.Color(0.56, 0.58, 0.55), Math.min(0.55, (h - 15.5) / 8));
        }

        colors[idx * 3] = biomeColor.r;
        colors[idx * 3 + 1] = biomeColor.g;
        colors[idx * 3 + 2] = biomeColor.b;
      }
    }

    geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geom.computeVertexNormals();

    const terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      bumpMap: textureFactory.getTerrainMicroBump(),
      bumpScale: 0.34,
      roughness: 0.88,
      metalness: 0.05,
      flatShading: false,
    });

    // 注入自定义 GLSL：三层战争迷雾 + 严冬积雪 + 暴雨泥泞 + 远景古风舆图等高线无级融合
    terrainMat.onBeforeCompile = (shader) => {
      shader.uniforms.uFogTex = this.uniforms.uFogTex;
      shader.uniforms.uWeatherWinter = this.uniforms.uWeatherWinter;
      shader.uniforms.uWeatherRain = this.uniforms.uWeatherRain;
      shader.uniforms.uStrategicBlend = this.uniforms.uStrategicBlend;
      shader.uniforms.uTime = this.uniforms.uTime;
      shader.uniforms.uWorldSize = this.uniforms.uWorldSize;

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
           varying vec3 vWorldPos;
           varying vec3 vWorldNormal;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           vec4 wp4 = modelMatrix * vec4(transformed, 1.0);
           vWorldPos = wp4.xyz;
           vWorldNormal = normalize(mat3(modelMatrix) * objectNormal);`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
           uniform sampler2D uFogTex;
           uniform float uWeatherWinter;
           uniform float uWeatherRain;
           uniform float uStrategicBlend;
           uniform float uTime;
           uniform float uWorldSize;
           varying vec3 vWorldPos;
           varying vec3 vWorldNormal;

           float hash21(vec2 p) {
             p = fract(p * vec2(123.34, 456.21));
             p += dot(p, p + 45.32);
             return fract(p.x * p.y);
           }
           float vnoise(vec2 p) {
             vec2 i = floor(p);
             vec2 f = fract(p);
             f = f * f * (3.0 - 2.0 * f);
             float a = hash21(i);
             float b = hash21(i + vec2(1.0, 0.0));
             float c = hash21(i + vec2(0.0, 1.0));
             float d = hash21(i + vec2(1.0, 1.0));
             return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
           }
           float fbmDetail(vec2 p) {
             return vnoise(p) * 0.55 + vnoise(p * 2.13 + 7.1) * 0.3 + vnoise(p * 4.71 - 3.4) * 0.15;
           }`
        )
        .replace(
          '#include <dithering_fragment>',
          `
          vec2 fogUv = (vWorldPos.xz / uWorldSize) + 0.5;
          fogUv = clamp(fogUv, 0.002, 0.998);
          vec4 fogSample = texture2D(uFogTex, fogUv);
          float explored = fogSample.r; // 0 = 未探黑雾, 1 = 已探
          float visible = fogSample.g;  // 0 = 灰雾, 1 = 实时亮区

          // ---- 真实自然写实微地貌着色（消除平坦塑料感）----
          float macroN = fbmDetail(vWorldPos.xz * 0.14);
          float microN = fbmDetail(vWorldPos.xz * 0.72);
          float slopeFactor = clamp(1.0 - vWorldNormal.y, 0.0, 1.0);

          // 1) 黄土草甸与关中田垄自然肌理（轻微色相起伏与干湿草斑）
          vec3 dryGrass = vec3(0.46, 0.42, 0.27);
          vec3 lushGrass = vec3(0.24, 0.34, 0.19);
          float meadowMask = smoothstep(2.2, 4.2, vWorldPos.y) * (1.0 - smoothstep(0.18, 0.45, slopeFactor));
          vec3 meadowTex = mix(lushGrass, dryGrass, smoothstep(0.32, 0.74, macroN));
          // 关中低地自然田垄隐约条纹
          float furrow = sin(vWorldPos.x * 1.15 + macroN * 2.4) * sin(vWorldPos.z * 1.15 - macroN * 1.8);
          meadowTex *= (0.93 + 0.07 * furrow + (microN - 0.5) * 0.14);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, gl_FragColor.rgb * 0.52 + meadowTex * 0.55, meadowMask * 0.65);

          // 2) 峭壁沉积岩层纹理（参考真实秦岭/函谷关风化岩壁）
          float strata = sin(vWorldPos.y * 2.8 + macroN * 4.5) * 0.5 + 0.5;
          vec3 cliffCol = mix(vec3(0.22, 0.21, 0.19), vec3(0.38, 0.34, 0.29), strata) * (0.85 + microN * 0.3);
          float cliffMask = smoothstep(0.16, 0.42, slopeFactor);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, cliffCol, cliffMask * 0.82);

          // 3) 真实水岸鹅卵石与湿润河滩过渡（水面 y = 1.65 附近）
          float shoreDist = vWorldPos.y - 1.65;
          float wetBand = 1.0 - smoothstep(-0.3, 0.95, shoreDist);
          float pebble = smoothstep(0.35, 0.75, vnoise(vWorldPos.xz * 2.6));
          vec3 shoreCol = mix(vec3(0.26, 0.24, 0.20), vec3(0.45, 0.40, 0.31), pebble);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, shoreCol * (0.72 + 0.28 * smoothstep(-0.1, 0.7, shoreDist)), wetBand * 0.78);

          // 3.5) 秦直驰道古驿道（双干线夯土官道：自咸阳东门直贯中原平川通向函谷关与赤壁古渡）
          float roadCurveA = (vWorldPos.z - 22.0) + (vWorldPos.x + 42.0) * 0.44 + sin(vWorldPos.x * 0.05) * 5.2;
          float roadCurveB = (vWorldPos.z - 16.0) - (vWorldPos.x + 36.0) * 0.18 + cos(vWorldPos.x * 0.04) * 6.0;
          float roadDist = min(abs(roadCurveA), abs(roadCurveB));
          float roadBand = (1.0 - smoothstep(1.6, 4.1, roadDist)) * smoothstep(1.95, 2.7, vWorldPos.y) * (1.0 - cliffMask);
          vec3 roadCol = vec3(0.53, 0.43, 0.30) * (0.86 + microN * 0.26);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, roadCol, roadBand * 0.84);

          // 严冬全域真实覆雪（连关中平原与山脊均覆白雪，清晰凸显严冬气象）
          float snowMask = smoothstep(1.75, 5.2, vWorldPos.y + macroN * 1.8) * smoothstep(0.28, 0.82, vWorldNormal.y) * uWeatherWinter;
          gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.86, 0.89, 0.93) * (0.92 + microN * 0.12), snowMask * 0.88);

          // 暴雨湿润泥泞反光变暗
          gl_FragColor.rgb *= mix(1.0, 0.74, uWeatherRain * 0.6);

          // 远景战略层：平滑过渡为古风绢本舆图 + 水墨等高线
          if (uStrategicBlend > 0.01) {
            float contour = abs(fract(vWorldPos.y * 0.55) - 0.5);
            float contourLine = 1.0 - smoothstep(0.0, 0.075, contour);
            vec3 parchment = mix(vec3(0.76, 0.69, 0.55), vec3(0.42, 0.37, 0.29), smoothstep(2.0, 17.0, vWorldPos.y));
            parchment = mix(parchment, vec3(0.18, 0.16, 0.14), contourLine * 0.42);
            gl_FragColor.rgb = mix(gl_FragColor.rgb, parchment, uStrategicBlend * 0.78);
          }

          // 三层战争迷雾混合（已探索灰雾保留山水画意；未探索黑雾呈柔和水墨云霭）
          float luma = dot(gl_FragColor.rgb, vec3(0.299, 0.587, 0.114));
          vec3 greyFogColor = vec3(luma * 0.55, luma * 0.51, luma * 0.43);
          vec3 litOrGrey = mix(greyFogColor, gl_FragColor.rgb, smoothstep(0.05, 0.85, visible));

          float mistPattern = fbmDetail(vWorldPos.xz * 0.045 + vec2(uTime * 0.02, -uTime * 0.015));
          // 真实自然暗云浓霭未探索层（既有浓重未知感，又能与真实天空地平线自然衔接）
          vec3 unexploredInk = mix(vec3(0.16, 0.19, 0.22), vec3(0.27, 0.30, 0.33), mistPattern);
          gl_FragColor.rgb = mix(unexploredInk, litOrGrey, smoothstep(0.08, 0.85, explored));

          #include <dithering_fragment>
          `
        );
    };

    const terrain = new THREE.Mesh(geom, terrainMat);
    terrain.receiveShadow = true;
    terrain.castShadow = false;
    terrain.name = 'terrain';

    // 大江水体（真实水深吸收 + 流动波纹法线 + 太阳碎金高光 + 菲涅尔天光反射 + 岸边白沫 + 严冬冰裂）
    const waterGeom = new THREE.PlaneGeometry(this.worldSize, this.worldSize, 96, 96);
    waterGeom.rotateX(-Math.PI / 2);
    // 将河床水深写入顶点属性 aDepth，精准驱动浅滩透明与岸边浪花白沫！
    const wPosAttr = waterGeom.attributes.position as THREE.BufferAttribute;
    const depths = new Float32Array(wPosAttr.count);
    for (let i = 0; i < wPosAttr.count; i++) {
      const wx = wPosAttr.getX(i);
      const wz = wPosAttr.getZ(i);
      depths[i] = Math.max(0, this.waterLevel - this.getHeightAt(wx, wz));
    }
    waterGeom.setAttribute('aDepth', new THREE.BufferAttribute(depths, 1));

    const waterMat = new THREE.ShaderMaterial({
      transparent: true,
      uniforms: this.waterUniforms,
      vertexShader: `
        attribute float aDepth;
        uniform float uTime;
        uniform float uFrozen;
        varying vec3 vWPos;
        varying float vDepth;
        void main() {
          vec3 p = position;
          float wave = (sin(p.x * 0.42 + uTime * 2.1) * 0.55 + cos(p.z * 0.36 - uTime * 1.65) * 0.45) * 0.075 * (1.0 - uFrozen);
          p.y += wave;
          vec4 wp = modelMatrix * vec4(p, 1.0);
          vWPos = wp.xyz;
          vDepth = aDepth;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uFrozen;
        uniform sampler2D uFogTex;
        uniform float uWorldSize;
        varying vec3 vWPos;
        varying float vDepth;

        float wHash(vec2 p) {
          p = fract(p * vec2(127.1, 311.7));
          p += dot(p, p + 34.5);
          return fract(p.x * p.y);
        }
        float wNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(wHash(i), wHash(i + vec2(1.0, 0.0)), f.x),
                     mix(wHash(i + vec2(0.0, 1.0)), wHash(i + vec2(1.0, 1.0)), f.x), f.y);
        }

        void main() {
          vec2 fogUv = clamp((vWPos.xz / uWorldSize) + 0.5, 0.002, 0.998);
          vec4 fog = texture2D(uFogTex, fogUv);

          // 双层错向流动江水波纹
          vec2 uv1 = vWPos.xz * 0.28 + vec2(uTime * 0.55, uTime * 0.18);
          vec2 uv2 = vWPos.xz * 0.52 + vec2(-uTime * 0.32, uTime * 0.44);
          float r1 = wNoise(uv1);
          float r2 = wNoise(uv2);
          float ripple = r1 * 0.55 + r2 * 0.45;

          // 伪法线扰动计算太阳碎金高光与菲涅尔天光反射
          vec3 N = normalize(vec3((r1 - 0.5) * 0.45, 1.0, (r2 - 0.5) * 0.45));
          vec3 V = normalize(cameraPosition - vWPos);
          vec3 L = normalize(vec3(0.62, 0.72, 0.45));
          vec3 H = normalize(L + V);
          float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0);
          float spec = pow(max(dot(N, H), 0.0), 42.0) * (1.0 - uFrozen * 0.5);

          // 真实水深颜色吸收（浅滩琥珀青绿 -> 深水墨绿玄青）
          float depthT = smoothstep(0.05, 2.2, vDepth);
          vec3 shallowCol = vec3(0.21, 0.36, 0.33);
          vec3 deepCol = vec3(0.06, 0.17, 0.21);
          vec3 riverCol = mix(shallowCol, deepCol, depthT);
          // 融入菲涅尔暖金天光倒影与碎金波光
          riverCol = mix(riverCol, vec3(0.45, 0.44, 0.39), fresnel * 0.42);
          riverCol += vec3(1.0, 0.88, 0.65) * spec * 0.75;

          // 岸边流动白沫细浪
          float shoreFoam = (1.0 - smoothstep(0.04, 0.52, vDepth)) * smoothstep(0.42, 0.72, ripple + sin(uTime * 2.2 + vDepth * 8.0) * 0.12);
          riverCol = mix(riverCol, vec3(0.76, 0.82, 0.80), shoreFoam * 0.65 * (1.0 - uFrozen));

          // 严冬结冰：冰面裂纹与寒光高光
          float crack = 1.0 - smoothstep(0.02, 0.1, abs(wNoise(vWPos.xz * 0.38) - 0.5));
          vec3 iceCol = mix(vec3(0.64, 0.76, 0.84), vec3(0.88, 0.94, 0.98), crack * 0.75 + fresnel * 0.3);
          iceCol += vec3(0.95, 0.98, 1.0) * spec * 0.55;

          vec3 col = mix(riverCol, iceCol, uFrozen);

          vec3 greyCol = col * 0.48;
          vec3 visCol = mix(greyCol, col, smoothstep(0.08, 0.85, fog.g));
          vec3 finalCol = mix(vec3(0.055, 0.055, 0.06), visCol, smoothstep(0.08, 0.85, fog.r));
          float baseAlpha = mix(mix(0.62, 0.93, depthT), 0.96, uFrozen);
          gl_FragColor = vec4(finalCol, mix(0.96, baseAlpha, fog.r));
        }
      `,
    });

    const water = new THREE.Mesh(waterGeom, waterMat);
    water.position.y = this.waterLevel;
    water.name = 'water';

    this.terrainMesh = terrain;
    this.waterMesh = water;
    return { terrain, water };
  }

  public gridToWorld(g: number): number {
    return (g / (this.res - 1) - 0.5) * this.worldSize;
  }

  public worldToGrid(w: number): number {
    return ((w / this.worldSize) + 0.5) * (this.res - 1);
  }

  public getHeightAt(wx: number, wz: number): number {
    const N = this.res;
    const gx = Math.max(0, Math.min(N - 1.001, this.worldToGrid(wx)));
    const gz = Math.max(0, Math.min(N - 1.001, this.worldToGrid(wz)));
    const x0 = Math.floor(gx);
    const z0 = Math.floor(gz);
    const tx = gx - x0;
    const tz = gz - z0;
    const i00 = z0 * N + x0;
    const h00 = this.heights[i00];
    const h10 = this.heights[i00 + 1];
    const h01 = this.heights[i00 + N];
    const h11 = this.heights[i00 + N + 1];
    return (h00 * (1 - tx) + h10 * tx) * (1 - tz) + (h01 * (1 - tx) + h11 * tx) * tz;
  }

  public getSurfaceY(wx: number, wz: number): number {
    return Math.max(this.getHeightAt(wx, wz), this.waterLevel);
  }

  public getBiomeAt(wx: number, wz: number): TerrainBiome {
    const N = this.res;
    const gx = Math.max(0, Math.min(N - 1, Math.round(this.worldToGrid(wx))));
    const gz = Math.max(0, Math.min(N - 1, Math.round(this.worldToGrid(wz))));
    return this.biomes[gz * N + gx];
  }

  public computeGridSlope(gx: number, gz: number): number {
    const N = this.res;
    const x0 = Math.max(0, gx - 1);
    const x1 = Math.min(N - 1, gx + 1);
    const z0 = Math.max(0, gz - 1);
    const z1 = Math.min(N - 1, gz + 1);
    const dx = (this.heights[gz * N + x1] - this.heights[gz * N + x0]) * 0.5;
    const dz = (this.heights[z1 * N + gx] - this.heights[z0 * N + gx]) * 0.5;
    return Math.hypot(dx, dz);
  }

  /** 地形通行代价（用于流场寻路与实际行军速率：深水设高昂涉水代价而非彻底死锁，确保部队优先走渡口且永不卡死） */
  public getMovementCost(biome: TerrainBiome, weather: WeatherType, isCavalry: boolean): number {
    if (biome === 'mountain') return 28; // 绝壁极高代价，流场优先绕行关隘
    if (biome === 'water') {
      return weather === 'winter' ? 1.15 : 16.0; // 非严冬涉水极慢且受击+30%，流场自动绕走渡口，绝不死锁
    }
    let cost = 1.0;
    if (biome === 'ford') cost = weather === 'winter' ? 1.1 : 2.1;
    else if (biome === 'plateau') cost = 1.5;
    else if (biome === 'forest') cost = isCavalry ? 2.1 : 1.18;
    else if (biome === 'pass') cost = 1.02;
    if (weather === 'rain') cost *= 1.32;
    return cost;
  }

  public getBiomeLabel(biome: TerrainBiome): string {
    const labels: Record<TerrainBiome, string> = {
      water: '大江深水',
      ford: '渡口浅滩',
      basin: '沃土盆地',
      plain: '中原平川',
      forest: '密林伏地',
      plateau: '高原山脊',
      mountain: '险峰峭壁',
      pass: '险要关隘',
    };
    return labels[biome];
  }
}
