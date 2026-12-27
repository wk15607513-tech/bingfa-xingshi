// ============================================================================
// 类 Minecraft 无限世界区块流式生成引擎 (InfiniteChunkSystem)
// 支持玩家向东西南北任意方向无限探索：
// - 自动围绕相机与斥候流式加载 3×3 区块 (每块 240×240 世界单位)，远离自动回收显存
// - 连续世界坐标确定性噪声确保跨区块无缝衔接
// - 每个新探索区块自动生成专属地形、江河水系、双树种林海、峭壁奇石、以及可攻掠的边塞雄关/诸侯坞堡！
// ============================================================================

import * as THREE from 'three';
import { City, FactionId, GAME_CONFIG, WeatherType } from '../types/game';
import {
  buildAutumnCypressGeometry,
  buildInkPineGeometry,
  buildSculptedBoulderGeometry,
  createWindSwayFoliageMaterial,
} from './TerracottaAssetFactory';
import { createPRNG, TerrainSystem } from './TerrainGenerator';
import { textureFactory } from './ProceduralTextureFactory';

interface LoadedChunk {
  key: string;
  cx: number;
  cz: number;
  group: THREE.Group;
  frontierCity?: City;
}

const FRONTIER_NAMES = [
  '雁门雄关', '阳关古塞', '玉门烽燧', '陇西堡', '巴蜀剑阁', '云梦泽坞',
  '琅琊海城', '上谷边塞', '九原铁壁', '居庸险隘', '汉中粮台', '江陵水寨',
  '武关石城', '萧关驿堡', '彭城古垒', '蓟北高城', '河西驼城', '南阳宛城',
];

export class InfiniteChunkSystem {
  public readonly chunkSize = GAME_CONFIG.worldSize; // 240
  public loadedChunks = new Map<string, LoadedChunk>();
  private parentGroup: THREE.Group;
  private terrain: TerrainSystem;
  private uTime: { value: number };
  private seed = 202608;
  private onChunkCitySpawned: (city: City) => void;
  private spawnedCityKeys = new Set<string>();

  // 共享外围区块材质（同步主地形微地貌着色与天气变化，跨区块视觉 100% 无缝衔接！）
  private sharedWaterUniforms = {
    uTime: { value: 0 },
    uFrozen: { value: 0 },
  };
  private outerTerrainUniforms = {
    uWeatherWinter: { value: 0 },
    uWeatherRain: { value: 0 },
  };
  private outerTerrainMat: THREE.MeshStandardMaterial;
  private outerTreeMat: THREE.MeshStandardMaterial;
  private outerRockMat: THREE.MeshStandardMaterial;

  constructor(
    parentGroup: THREE.Group,
    terrain: TerrainSystem,
    uTime: { value: number },
    onChunkCitySpawned: (city: City) => void
  ) {
    this.parentGroup = parentGroup;
    this.terrain = terrain;
    this.uTime = uTime;
    this.onChunkCitySpawned = onChunkCitySpawned;
    this.outerTreeMat = createWindSwayFoliageMaterial(uTime, this.outerTerrainUniforms.uWeatherWinter, 0.14);
    this.outerRockMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0.05 });

    this.outerTerrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      bumpMap: textureFactory.getTerrainMicroBump(),
      bumpScale: 0.34,
      roughness: 0.9,
      metalness: 0.04,
    });
    this.outerTerrainMat.onBeforeCompile = (shader) => {
      shader.uniforms.uWeatherWinter = this.outerTerrainUniforms.uWeatherWinter;
      shader.uniforms.uWeatherRain = this.outerTerrainUniforms.uWeatherRain;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vWPos;\nvarying vec3 vWNorm;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWNorm = normalize(mat3(modelMatrix) * objectNormal);`);
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
           uniform float uWeatherWinter;
           uniform float uWeatherRain;
           varying vec3 vWPos;
           varying vec3 vWNorm;
           float oh21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
           float ovn(vec2 p){vec2 i=floor(p);vec2 f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(oh21(i),oh21(i+vec2(1,0)),f.x),mix(oh21(i+vec2(0,1)),oh21(i+vec2(1,1)),f.x),f.y);}`
        )
        .replace(
          '#include <dithering_fragment>',
          `float mn = ovn(vWPos.xz * 0.16) * 0.65 + ovn(vWPos.xz * 0.65) * 0.35;
           float sl = clamp(1.0 - vWNorm.y, 0.0, 1.0);
           vec3 cliff = mix(vec3(0.20,0.19,0.17), vec3(0.35,0.31,0.26), sin(vWPos.y*2.6+mn*4.0)*0.5+0.5);
           gl_FragColor.rgb = mix(gl_FragColor.rgb * (0.86 + mn * 0.24), cliff, smoothstep(0.18, 0.44, sl) * 0.8);
           float shore = 1.0 - smoothstep(-0.2, 0.9, vWPos.y - 1.65);
           gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.36,0.32,0.25), shore * 0.72);
           float snow = smoothstep(4.5, 11.5, vWPos.y + mn * 2.2) * smoothstep(0.4, 0.88, vWNorm.y) * uWeatherWinter;
           gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.84,0.88,0.92), snow * 0.85);
           gl_FragColor.rgb *= mix(1.0, 0.76, uWeatherRain * 0.55);
           #include <dithering_fragment>`
        );
    };
  }

  public reset(seed: number): void {
    this.seed = seed;
    for (const ch of this.loadedChunks.values()) {
      this.disposeChunk(ch);
    }
    this.loadedChunks.clear();
    this.spawnedCityKeys.clear();
  }

  public getChunkCoord(w: number): number {
    return Math.floor((w + this.chunkSize * 0.5) / this.chunkSize);
  }

  /** 连续世界坐标确定性高度采样（所有外围区块共用，天然保证跨区块零接缝！） */
  public sampleInfiniteHeight(wx: number, wz: number): number {
    // 若位于中心主战区 Chunk(0,0) 内，返回精确水文侵蚀高度
    const half = this.chunkSize * 0.5;
    if (Math.abs(wx) <= half && Math.abs(wz) <= half) {
      return this.terrain.getHeightAt(wx, wz);
    }

    // 连续多频三角/哈希分形高度（全宇宙坐标连续，任意远处平滑衔接）
    const s = this.seed * 0.00137;
    const hMacro =
      4.8 +
      Math.sin(wx * 0.014 + s) * Math.cos(wz * 0.013 - s * 0.7) * 5.2 +
      Math.sin((wx + wz) * 0.009 + s * 1.3) * 3.8 +
      Math.cos((wx - wz) * 0.021 - s * 0.4) * 2.4;

    // 蜿蜒无限大江河道
    const riverDist = Math.abs(Math.sin(wx * 0.011 + s) * 46 - ((wz + 120) % 240 - 120) * 0.85);
    let h = hMacro;
    if (riverDist < 15) {
      const t = Math.cos((riverDist / 15) * Math.PI * 0.5);
      h -= t * t * 7.2;
    }

    // 险峻山脉带
    const ridge = Math.abs(Math.sin(wx * 0.017 - wz * 0.012 + s * 2.1));
    if (ridge > 0.78) {
      h += ((ridge - 0.78) / 0.22) * 11.5;
    }

    const proceduralH = Math.max(-1.6, Math.min(22, h));

    // 在主战区边缘 18 单位缓冲带内平滑缝合中心块与外围无限块（零断崖裂缝！）
    const edgeDist = Math.max(Math.abs(wx) - half, Math.abs(wz) - half);
    if (edgeDist > 0 && edgeDist < 20) {
      const clampedX = Math.max(-half, Math.min(half, wx));
      const clampedZ = Math.max(-half, Math.min(half, wz));
      const borderH = this.terrain.getHeightAt(clampedX, clampedZ);
      const t = edgeDist / 20;
      const smoothT = t * t * (3 - 2 * t);
      return borderH * (1 - smoothT) + proceduralH * smoothT;
    }

    return proceduralH;
  }

  /** 每帧围绕相机坐标动态流式加载/卸载周围 3×3 无限区块 */
  public update(camX: number, camZ: number, weather: WeatherType): { cx: number; cz: number; activeCount: number } {
    this.sharedWaterUniforms.uTime.value = this.uTime.value;
    this.sharedWaterUniforms.uFrozen.value = weather === 'winter' ? 1.0 : 0.0;
    this.outerTerrainUniforms.uWeatherWinter.value = weather === 'winter' ? 1.0 : 0.0;
    this.outerTerrainUniforms.uWeatherRain.value = weather === 'rain' ? 1.0 : 0.0;

    const ccx = this.getChunkCoord(camX);
    const ccz = this.getChunkCoord(camZ);
    const wantedKeys = new Set<string>();

    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const nx = ccx + dx;
        const nz = ccz + dz;
        if (nx === 0 && nz === 0) continue; // (0,0) 由主 TerrainSystem 负责
        const key = `${nx}_${nz}`;
        wantedKeys.add(key);
        if (!this.loadedChunks.has(key)) {
          this.loadChunk(nx, nz, key);
        }
      }
    }

    // 回收远离视野的区块，保证无限探索显存恒定不增长
    for (const [key, ch] of this.loadedChunks) {
      if (!wantedKeys.has(key)) {
        this.disposeChunk(ch);
        this.loadedChunks.delete(key);
      }
    }

    return { cx: ccx, cz: ccz, activeCount: this.loadedChunks.size + 1 };
  }

  private loadChunk(cx: number, cz: number, key: string): void {
    const group = new THREE.Group();
    const originX = cx * this.chunkSize;
    const originZ = cz * this.chunkSize;
    const segs = 48;
    const chunkHash = ((cx * 73856093) ^ (cz * 19349663) ^ this.seed) >>> 0;
    const rng = createPRNG(chunkHash);

    // 1. 生成无缝拼接地形网格
    const geom = new THREE.PlaneGeometry(this.chunkSize, this.chunkSize, segs, segs);
    geom.rotateX(-Math.PI / 2);
    const pos = geom.attributes.position as THREE.BufferAttribute;
    const cols = new Float32Array(pos.count * 3);
    const col = new THREE.Color();

    const treeSpots: Array<{ x: number; y: number; z: number; s: number; r: number }> = [];
    const rockSpots: Array<{ x: number; y: number; z: number; s: number; r: number }> = [];

    // 按方位赋予宏观自然地貌风貌（北漠草原 / 西域高原 / 东南水乡 / 关中沃野）
    const isNorthSteppe = cz < 0;
    const isWestHighland = cx < 0;

    for (let i = 0; i < pos.count; i++) {
      const lx = pos.getX(i);
      const lz = pos.getZ(i);
      const wx = originX + lx;
      const wz = originZ + lz;
      const h = this.sampleInfiniteHeight(wx, wz);
      pos.setY(i, h);

      if (h < this.terrain.waterLevel) {
        col.setRGB(0.11, 0.21, 0.24);
      } else if (h < this.terrain.waterLevel + 0.9) {
        col.setRGB(0.47, 0.42, 0.31); // 湿润沙石河岸
      } else if (h > 13.5) {
        col.setRGB(0.32, 0.35, 0.34); // 青灰险峰
      } else if (h > 8.2) {
        col.setRGB(isWestHighland ? 0.54 : 0.46, 0.43, 0.31); // 黄土高原/山脊
      } else {
        col.setRGB(isNorthSteppe ? 0.42 : 0.31, isNorthSteppe ? 0.41 : 0.42, 0.24);
      }

      cols[i * 3] = col.r;
      cols[i * 3 + 1] = col.g;
      cols[i * 3 + 2] = col.b;

      // 散布自然树林与山崖巨石（高密度营造真实边塞山林感）
      if (h > this.terrain.waterLevel + 0.9 && h < 9.2 && rng() < 0.11 && treeSpots.length < 160) {
        treeSpots.push({ x: lx, y: h - 0.12, z: lz, s: 0.85 + rng() * 0.78, r: rng() * Math.PI * 2 });
      } else if (h > 8.4 && rng() < 0.12 && rockSpots.length < 75) {
        rockSpots.push({ x: lx, y: h - 0.35, z: lz, s: 0.9 + rng() * 1.9, r: rng() * Math.PI * 2 });
      }
    }

    geom.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    geom.computeVertexNormals();

    const terrainMesh = new THREE.Mesh(geom, this.outerTerrainMat);
    terrainMesh.position.set(originX, 0, originZ);
    terrainMesh.receiveShadow = true;
    group.add(terrainMesh);

    // 2. 区块江河水体平面
    const waterGeom = new THREE.PlaneGeometry(this.chunkSize, this.chunkSize, 16, 16);
    waterGeom.rotateX(-Math.PI / 2);
    const waterMat = new THREE.ShaderMaterial({
      transparent: true,
      uniforms: this.sharedWaterUniforms,
      vertexShader: `
        varying vec3 vWp;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWp = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uFrozen;
        varying vec3 vWp;
        void main() {
          float s = sin(vWp.x * 0.25 + uTime * 1.8) * cos(vWp.z * 0.25 - uTime * 1.4) * 0.5 + 0.5;
          vec3 water = mix(vec3(0.08, 0.22, 0.26), vec3(0.18, 0.36, 0.38), s * 0.6);
          vec3 ice = mix(vec3(0.66, 0.78, 0.86), vec3(0.86, 0.94, 0.98), s * 0.45);
          gl_FragColor = vec4(mix(water, ice, uFrozen), mix(0.84, 0.95, uFrozen));
        }
      `,
    });
    const waterMesh = new THREE.Mesh(waterGeom, waterMat);
    waterMesh.position.set(originX, this.terrain.waterLevel, originZ);
    group.add(waterMesh);

    // 3. 实例化外围森林与峭壁巨石
    const dummy = new THREE.Object3D();
    if (treeSpots.length > 0) {
      const treeGeom = chunkHash % 2 === 0 ? buildInkPineGeometry() : buildAutumnCypressGeometry();
      const treeInst = new THREE.InstancedMesh(treeGeom, this.outerTreeMat, treeSpots.length);
      treeInst.frustumCulled = false;
      for (let i = 0; i < treeSpots.length; i++) {
        const t = treeSpots[i];
        dummy.position.set(originX + t.x, t.y, originZ + t.z);
        dummy.rotation.set(0, t.r, 0);
        dummy.scale.setScalar(t.s);
        dummy.updateMatrix();
        treeInst.setMatrixAt(i, dummy.matrix);
      }
      treeInst.instanceMatrix.needsUpdate = true;
      group.add(treeInst);
    }

    if (rockSpots.length > 0) {
      const rockGeom = buildSculptedBoulderGeometry();
      const rockInst = new THREE.InstancedMesh(rockGeom, this.outerRockMat, rockSpots.length);
      rockInst.frustumCulled = false;
      for (let i = 0; i < rockSpots.length; i++) {
        const rk = rockSpots[i];
        dummy.position.set(originX + rk.x, rk.y, originZ + rk.z);
        dummy.rotation.set(0, rk.r, 0);
        dummy.scale.setScalar(rk.s);
        dummy.updateMatrix();
        rockInst.setMatrixAt(i, dummy.matrix);
      }
      rockInst.instanceMatrix.needsUpdate = true;
      group.add(rockInst);
    }

    // 4. 在每个首次探索的无限区块中心近景处，必选干燥高地生成一座【边塞雄关/诸侯坞堡】（抵达即见实景雄关！）
    let frontierCity: City | undefined;
    let cityWx = originX + 14;
    let cityWz = originZ - 10;
    let cityH = this.sampleInfiniteHeight(cityWx, cityWz);
    // 若中心恰好落水，螺旋寻找最近干燥平地
    if (cityH <= this.terrain.waterLevel + 0.8 || cityH > 13.0) {
      for (let rad = 16; rad <= 75; rad += 12) {
        let ok = false;
        for (let a = 0; a < 12; a++) {
          const tx = originX + Math.cos((a / 12) * Math.PI * 2) * rad;
          const tz = originZ + Math.sin((a / 12) * Math.PI * 2) * rad;
          const th = this.sampleInfiniteHeight(tx, tz);
          if (th > this.terrain.waterLevel + 1.0 && th < 12.5) {
            cityWx = tx;
            cityWz = tz;
            cityH = th;
            ok = true;
            break;
          }
        }
        if (ok) break;
      }
    }
    if (cityH > this.terrain.waterLevel + 0.5) {
      const factions: FactionId[] = ['wei', 'chu', 'zhao', 'rebel'];
      const fac = factions[chunkHash % factions.length];
      const idxName = Math.abs(cx * 31 + cz * 17 + (chunkHash % 97)) % FRONTIER_NAMES.length;
      const name = `${FRONTIER_NAMES[idxName]}·[${cx},${cz}]`;
      const wallLv = 1 + (chunkHash % 3);

      // 只向全局 GameEngine 注册一次该区块城池（GameEngine.syncCityMesh 持久管理网格，绝不重复叠加！）
      if (!this.spawnedCityKeys.has(key)) {
        this.spawnedCityKeys.add(key);
        frontierCity = {
          id: `city_chunk_${cx}_${cz}`,
          name,
          faction: fac,
          x: cityWx,
          z: cityWz,
          isCapital: false,
          wallLevel: wallLv,
          wallHp: 950 + wallLv * 380,
          maxWallHp: 950 + wallLv * 380,
          citadelHp: 1000,
          maxCitadelHp: 1000,
          garrison: 210 + (chunkHash % 140),
          maxGarrison: 210 + (chunkHash % 140),
          garrisonMorale: 84,
          siegeStage: 'none',
          hasSecretTunnel: wallLv >= 3,
          tunnelCooldown: 0,
          stockpile: {
            grain: 2400 + (chunkHash % 1400),
            wood: 1500 + (chunkHash % 900),
            iron: 850 + (chunkHash % 650),
            stone: 1400 + (chunkHash % 800),
          },
          protectedFloor: 300,
          truceRemainingSec: 0,
          shieldRemainingSec: 0,
          scoutedTimer: 0,
        };
        this.onChunkCitySpawned(frontierCity);
      }
    }

    this.parentGroup.add(group);
    this.loadedChunks.set(key, { key, cx, cz, group, frontierCity });
  }

  private disposeChunk(ch: LoadedChunk): void {
    this.parentGroup.remove(ch.group);
    ch.group.traverse((obj) => {
      if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
    });
  }
}
