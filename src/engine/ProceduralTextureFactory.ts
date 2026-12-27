// ============================================================================
// 3A 过程化 PBR 纹理与名将水墨工笔肖像工厂 (ProceduralTextureFactory)
// 生成高细节法线/粗糙度/漫反射纹理：
// 1. 秦汉鱼鳞札甲 & 陶土微颗粒 PBR 贴图
// 2. 夯土青砖城墙 & 包铁铆钉城防 PBR 贴图
// 3. 秦汉筒瓦屋檐贴图
// 4. 青绿山水地形微地貌法线贴图
// 5. 历史名将青铜圆章工笔肖像（用于点将台、抽卡降临与军团卡片）
// ============================================================================

import * as THREE from 'three';
import { FactionId, General } from '../types/game';

export interface PBRTextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap?: THREE.CanvasTexture;
}

class ProceduralTextureFactory {
  private cache = new Map<string, PBRTextureSet>();
  private portraitCache = new Map<string, string>();

  /** 1. 秦汉兵马俑陶土与鱼鳞甲片微纹理（赋予实例化兵马俑真实雕塑与甲胄质感） */
  public getTerracottaArmorPBR(): PBRTextureSet {
    const key = 'terracotta_armor';
    if (this.cache.has(key)) return this.cache.get(key)!;

    const size = 256;
    const colCanvas = document.createElement('canvas');
    colCanvas.width = size;
    colCanvas.height = size;
    const c = colCanvas.getContext('2d')!;

    const bumpCanvas = document.createElement('canvas');
    bumpCanvas.width = size;
    bumpCanvas.height = size;
    const b = bumpCanvas.getContext('2d')!;

    // 陶土基底微颗粒
    c.fillStyle = '#e8dfd2';
    c.fillRect(0, 0, size, size);
    b.fillStyle = '#808080';
    b.fillRect(0, 0, size, size);

    // 绘制秦俑甲片排布与青铜铆钉、丝绳编缀纹
    const rows = 16;
    const cols = 16;
    const rw = size / cols;
    const rh = size / rows;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const px = x * rw;
        const py = y * rh;
        const shade = 216 + ((x * 17 + y * 31) % 24);
        c.fillStyle = `rgb(${shade}, ${shade - 8}, ${shade - 18})`;
        c.fillRect(px + 1, py + 1, rw - 2, rh - 2);

        // 甲片阴影缝隙
        c.strokeStyle = 'rgba(42, 30, 22, 0.36)';
        c.lineWidth = 1.2;
        c.strokeRect(px + 0.5, py + 0.5, rw - 1, rh - 1);

        // 凹凸法线高度
        const grad = b.createLinearGradient(px, py, px, py + rh);
        grad.addColorStop(0, '#c8c8c8');
        grad.addColorStop(0.75, '#969696');
        grad.addColorStop(1, '#323232');
        b.fillStyle = grad;
        b.fillRect(px + 1, py + 1, rw - 2, rh - 2);

        // 甲片双孔青铜钉
        c.fillStyle = 'rgba(202, 160, 86, 0.55)';
        c.fillRect(px + rw * 0.3, py + rh * 0.35, 2, 2);
        c.fillRect(px + rw * 0.65, py + rh * 0.35, 2, 2);
        b.fillStyle = '#ffffff';
        b.fillRect(px + rw * 0.3, py + rh * 0.35, 2, 2);
        b.fillRect(px + rw * 0.65, py + rh * 0.35, 2, 2);
      }
    }

    // 细微风化划痕与陶窑斑点
    for (let i = 0; i < 900; i++) {
      const rx = (i * 73) % size;
      const ry = (i * 137) % size;
      const alpha = 0.04 + (i % 5) * 0.015;
      c.fillStyle = i % 2 === 0 ? `rgba(55, 42, 32, ${alpha})` : `rgba(255, 244, 224, ${alpha})`;
      c.fillRect(rx, ry, 2, 2);
    }

    const map = new THREE.CanvasTexture(colCanvas);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(2, 2);

    const bumpMap = new THREE.CanvasTexture(bumpCanvas);
    bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
    bumpMap.repeat.set(2, 2);

    const set = { map, bumpMap };
    this.cache.set(key, set);
    return set;
  }

  /** 2. 城墙贴图：初级夯土巨石 (ironClad=false) vs 高级包铁铆钉城防 (ironClad=true) */
  public getCityWallPBR(ironClad: boolean): PBRTextureSet {
    const key = ironClad ? 'wall_iron' : 'wall_stone';
    if (this.cache.has(key)) return this.cache.get(key)!;

    const size = 512;
    const colCanvas = document.createElement('canvas');
    colCanvas.width = size;
    colCanvas.height = size;
    const c = colCanvas.getContext('2d')!;

    const bumpCanvas = document.createElement('canvas');
    bumpCanvas.width = size;
    bumpCanvas.height = size;
    const b = bumpCanvas.getContext('2d')!;

    c.fillStyle = ironClad ? '#3b4048' : '#736859';
    c.fillRect(0, 0, size, size);
    b.fillStyle = '#555555';
    b.fillRect(0, 0, size, size);

    const rows = 12;
    const rowH = size / rows;
    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * 32;
      const cols = 8;
      const colW = size / cols;
      for (let col = -1; col <= cols; col++) {
        const bx = col * colW + offset;
        const by = r * rowH;
        const jitter = ((r * 29 + col * 47) & 31) - 15;
        if (ironClad) {
          const base = 66 + jitter * 0.5;
          c.fillStyle = `rgb(${base}, ${base + 5}, ${base + 11})`;
        } else {
          const base = 122 + jitter;
          c.fillStyle = `rgb(${base}, ${base - 11}, ${base - 24})`;
        }
        c.fillRect(bx + 2, by + 2, colW - 4, rowH - 4);

        // 勾缝阴影与青苔风化
        c.strokeStyle = ironClad ? 'rgba(18, 20, 24, 0.85)' : 'rgba(42, 34, 24, 0.72)';
        c.lineWidth = 3;
        c.strokeRect(bx + 1.5, by + 1.5, colW - 3, rowH - 3);

        // 凹凸块面
        b.fillStyle = '#b8b8b8';
        b.fillRect(bx + 3, by + 3, colW - 6, rowH - 6);
        b.strokeStyle = '#181818';
        b.lineWidth = 4;
        b.strokeRect(bx + 1, by + 1, colW - 2, rowH - 2);

        // 包铁城防独有：锻铁压条 + 青铜巨铆钉
        if (ironClad) {
          c.fillStyle = '#c89e52';
          b.fillStyle = '#ffffff';
          const studs: Array<[number, number]> = [
            [bx + 9, by + 9],
            [bx + colW - 11, by + 9],
            [bx + 9, by + rowH - 11],
            [bx + colW - 11, by + rowH - 11],
          ];
          for (const [sx, sy] of studs) {
            c.beginPath();
            c.arc(sx, sy, 2.4, 0, Math.PI * 2);
            c.fill();
            b.beginPath();
            b.arc(sx, sy, 3.0, 0, Math.PI * 2);
            b.fill();
          }
        }
      }
    }

    // 底部潮湿苔藓与岁月水渍
    const moss = c.createLinearGradient(0, size * 0.68, 0, size);
    moss.addColorStop(0, 'rgba(30, 44, 28, 0)');
    moss.addColorStop(1, 'rgba(24, 34, 22, 0.45)');
    c.fillStyle = moss;
    c.fillRect(0, size * 0.68, size, size * 0.32);

    const map = new THREE.CanvasTexture(colCanvas);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(2.5, 1);

    const bumpMap = new THREE.CanvasTexture(bumpCanvas);
    bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
    bumpMap.repeat.set(2.5, 1);

    const set = { map, bumpMap };
    this.cache.set(key, set);
    return set;
  }

  /** 3. 秦汉黑陶/黛青筒瓦屋顶纹理 */
  public getTileRoofPBR(tintHex: number): PBRTextureSet {
    const key = `roof_${tintHex}`;
    if (this.cache.has(key)) return this.cache.get(key)!;

    const size = 256;
    const colCanvas = document.createElement('canvas');
    colCanvas.width = size;
    colCanvas.height = size;
    const c = colCanvas.getContext('2d')!;

    const bumpCanvas = document.createElement('canvas');
    bumpCanvas.width = size;
    bumpCanvas.height = size;
    const b = bumpCanvas.getContext('2d')!;

    const baseCol = new THREE.Color(tintHex);
    const r0 = Math.round(baseCol.r * 255);
    const g0 = Math.round(baseCol.g * 255);
    const b0 = Math.round(baseCol.b * 255);

    const cols = 16;
    const colW = size / cols;
    for (let x = 0; x < cols; x++) {
      const gx = x * colW;
      const gr = c.createLinearGradient(gx, 0, gx + colW, 0);
      gr.addColorStop(0, `rgb(${Math.max(0, r0 - 28)},${Math.max(0, g0 - 28)},${Math.max(0, b0 - 28)})`);
      gr.addColorStop(0.5, `rgb(${Math.min(255, r0 + 26)},${Math.min(255, g0 + 26)},${Math.min(255, b0 + 26)})`);
      gr.addColorStop(1, `rgb(${Math.max(0, r0 - 32)},${Math.max(0, g0 - 32)},${Math.max(0, b0 - 32)})`);
      c.fillStyle = gr;
      c.fillRect(gx, 0, colW, size);

      const bgr = b.createLinearGradient(gx, 0, gx + colW, 0);
      bgr.addColorStop(0, '#222222');
      bgr.addColorStop(0.5, '#e8e8e8');
      bgr.addColorStop(1, '#222222');
      b.fillStyle = bgr;
      b.fillRect(gx, 0, colW, size);
    }

    // 横向瓦当叠压线
    for (let y = 0; y < size; y += 24) {
      c.fillStyle = 'rgba(0,0,0,0.34)';
      c.fillRect(0, y, size, 3);
      b.fillStyle = '#141414';
      b.fillRect(0, y, size, 3);
    }

    const map = new THREE.CanvasTexture(colCanvas);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(3, 2);

    const bumpMap = new THREE.CanvasTexture(bumpCanvas);
    bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
    bumpMap.repeat.set(3, 2);

    const set = { map, bumpMap };
    this.cache.set(key, set);
    return set;
  }

  /** 4. 青绿山水沙盘微地貌细节法线贴图（消除塑料感，增加岩石肌理与田垄细节） */
  public getTerrainMicroBump(): THREE.CanvasTexture {
    const key = 'terrain_micro_bump';
    if (this.cache.has(key)) return this.cache.get(key)!.bumpMap;

    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const img = ctx.createImageData(size, size);
    const d = img.data;

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        // 多频叠波 + 岩层条纹
        const n1 = Math.sin(x * 0.09 + Math.cos(y * 0.07) * 2.2) * 0.5 + 0.5;
        const n2 = Math.sin((x + y) * 0.23) * Math.cos((x - y) * 0.19) * 0.5 + 0.5;
        const grain = (((x * 374761393 + y * 668265263) ^ (x * y)) & 255) / 255;
        const v = Math.round((n1 * 0.45 + n2 * 0.3 + grain * 0.25) * 255);
        const i = (y * size + x) * 4;
        d[i] = v;
        d[i + 1] = v;
        d[i + 2] = v;
        d[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);

    const bumpMap = new THREE.CanvasTexture(canvas);
    bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
    bumpMap.repeat.set(22, 22);
    this.cache.set(key, { map: bumpMap, bumpMap });
    return bumpMap;
  }

  /** 5. 名将工笔水墨青铜肖像 DataURL（为点将台、抽卡降临与左侧卡片赋予 3A 人物视觉锚点） */
  public getGeneralPortraitDataURL(g: General): string {
    const key = `${g.id}_${g.faction}`;
    if (this.portraitCache.has(key)) return this.portraitCache.get(key)!;

    const w = 160;
    const h = 160;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;

    const bgPalette: Record<FactionId, [string, string]> = {
      player: ['#3a2814', '#16110c'],
      wei: ['#1c334a', '#0e1722'],
      chu: ['#4a1c19', '#1b0c0b'],
      zhao: ['#173d31', '#0b1c16'],
      rebel: ['#4d2612', '#1d0d08'],
    };
    const [c1, c2] = bgPalette[g.faction];
    const bg = ctx.createRadialGradient(80, 56, 12, 80, 86, 95);
    bg.addColorStop(0, c1);
    bg.addColorStop(1, c2);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // 水墨远山云气底纹
    ctx.fillStyle = 'rgba(240, 212, 146, 0.08)';
    ctx.beginPath();
    ctx.arc(80, 62, 54, 0, Math.PI * 2);
    ctx.fill();

    // 青铜甲胄双肩与披风剪影
    ctx.fillStyle = g.appearance.cloak === 'crimson' ? '#8f261e' : g.appearance.cloak === 'jade' ? '#2c6b54' : '#332c28';
    ctx.beginPath();
    ctx.moveTo(14, 160);
    ctx.quadraticCurveTo(32, 108, 80, 104);
    ctx.quadraticCurveTo(128, 108, 146, 160);
    ctx.closePath();
    ctx.fill();

    // 鱼鳞青铜胸甲高光
    const armorGrad = ctx.createLinearGradient(42, 105, 118, 160);
    armorGrad.addColorStop(0, '#c89c4e');
    armorGrad.addColorStop(0.5, '#6b5332');
    armorGrad.addColorStop(1, '#362a1d');
    ctx.fillStyle = armorGrad;
    ctx.beginPath();
    ctx.moveTo(34, 160);
    ctx.lineTo(48, 112);
    ctx.lineTo(112, 112);
    ctx.lineTo(126, 160);
    ctx.closePath();
    ctx.fill();

    // 兵马俑陶土雕像式刚毅脸庞
    ctx.fillStyle = '#c8a682';
    ctx.beginPath();
    ctx.ellipse(80, 74, 24, 30, 0, 0, Math.PI * 2);
    ctx.fill();

    // 眉眼与秦汉须髯（武略高者浓眉蓄须，谋士清癯）
    ctx.strokeStyle = '#2a201a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(64, 66);
    ctx.lineTo(75, 68);
    ctx.moveTo(96, 66);
    ctx.lineTo(85, 68);
    ctx.stroke();

    ctx.fillStyle = '#241a15';
    ctx.fillRect(67, 72, 6, 3);
    ctx.fillRect(87, 72, 6, 3);

    if (g.might >= 85) {
      // 秦将长须
      ctx.fillStyle = '#2b221e';
      ctx.beginPath();
      ctx.moveTo(66, 92);
      ctx.quadraticCurveTo(80, 114, 94, 92);
      ctx.quadraticCurveTo(80, 101, 66, 92);
      ctx.fill();
    }

    // 头冠 / 鹖冠将盔 / 谋士玉冠 / 斥候斗笠
    if (g.appearance.headgear === 'general_crest') {
      ctx.fillStyle = '#b98b3c';
      ctx.beginPath();
      ctx.arc(80, 52, 26, Math.PI, 0);
      ctx.fill();
      // 双赤红鹖尾翎
      ctx.strokeStyle = '#d94538';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(66, 36);
      ctx.quadraticCurveTo(46, 14, 34, 24);
      ctx.moveTo(94, 36);
      ctx.quadraticCurveTo(114, 14, 126, 24);
      ctx.stroke();
    } else if (g.appearance.headgear === 'iron_helm') {
      ctx.fillStyle = '#474c54';
      ctx.beginPath();
      ctx.arc(80, 54, 27, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#d9ab54';
      ctx.fillRect(76, 24, 8, 16);
    } else if (g.appearance.headgear === 'scout_cowl') {
      ctx.fillStyle = '#4f4634';
      ctx.beginPath();
      ctx.moveTo(32, 54);
      ctx.lineTo(80, 26);
      ctx.lineTo(128, 54);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillStyle = '#29221e';
      ctx.beginPath();
      ctx.arc(80, 52, 23, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#d4a650';
      ctx.fillRect(72, 26, 16, 12);
    }

    // 右上角朱砂篆印（姓氏单字）
    ctx.fillStyle = 'rgba(176, 42, 32, 0.92)';
    ctx.fillRect(118, 12, 30, 30);
    ctx.strokeStyle = '#f2cf84';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(118, 12, 30, 30);
    ctx.fillStyle = '#fff3d6';
    ctx.font = 'bold 20px "STKaiti", "KaiTi", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(g.surname, 133, 28);

    // 稀有度金边勾勒
    ctx.strokeStyle = g.rarity === 'SSR' ? '#f5cd6b' : g.rarity === 'SR' ? '#c28fff' : '#80bce6';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, w - 4, h - 4);

    const url = canvas.toDataURL('image/png');
    this.portraitCache.set(key, url);
    return url;
  }
}

export const textureFactory = new ProceduralTextureFactory();
