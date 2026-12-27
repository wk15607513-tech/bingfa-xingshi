// ============================================================================
// 3A 雕塑级兵马俑模块化建模库（含逐顶点骨骼权重 aBoneMask 驱动流畅步态与挥械衔接）
// + PBR 纹理 + 秦汉王城（含马面敌台/斗拱重檐/包铁铆钉）+ 多层山水环境资产库
// ============================================================================

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FactionId, UnitClass } from '../types/game';
import { textureFactory } from './ProceduralTextureFactory';

/** 势力主色调（玄秦金黑、大魏靛青、荆楚朱赤、代赵玄翠、叛军赭焰） */
export const FACTION_COLORS: Record<FactionId, { hex: number; css: string; name: string }> = {
  player: { hex: 0xd4a448, css: '#e0b354', name: '大秦（我军）' },
  wei: { hex: 0x4586c2, css: '#5ba0e0', name: '大魏' },
  chu: { hex: 0xc9463b, css: '#e0584c', name: '荆楚' },
  zhao: { hex: 0x3ba17d, css: '#4cc499', name: '代赵' },
  rebel: { hex: 0xdf6e28, css: '#f27f38', name: '倒戈叛军' },
};

/**
 * 骨骼部位标记：写入每顶点 `aBone` (vec4)
 * x = 左右肢体相位符号 (-1 左 / +1 右 / 0 躯干)
 * y = 腿部摆动权重 (0..1)
 * z = 手臂与兵器权重 (0..1)
 * w = 披风与红缨飘动权重 (0..1)
 */
type BoneTag = [number, number, number, number];
const BONE_BODY: BoneTag = [0, 0, 0, 0];
const BONE_LEG_L: BoneTag = [-1, 1, 0, 0];
const BONE_LEG_R: BoneTag = [1, 1, 0, 0];
const BONE_ARM_L: BoneTag = [-1, 0, 1, 0];
const BONE_ARM_R: BoneTag = [1, 0, 1, 0];
const BONE_CLOAK: BoneTag = [0, 0, 0, 1];

function prepPart(
  geom: THREE.BufferGeometry,
  hexColor: number,
  matrix?: THREE.Matrix4,
  bone: BoneTag = BONE_BODY
): THREE.BufferGeometry {
  const g = geom.index ? geom.toNonIndexed() : geom.clone();
  if (matrix) g.applyMatrix4(matrix);
  g.computeVertexNormals();
  const count = g.attributes.position.count;
  const col = new THREE.Color(hexColor);
  const colors = new Float32Array(count * 3);
  const bones = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;
    bones[i * 4] = bone[0];
    bones[i * 4 + 1] = bone[1];
    bones[i * 4 + 2] = bone[2];
    bones[i * 4 + 3] = bone[3];
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.setAttribute('aBone', new THREE.BufferAttribute(bones, 4));

  if (!g.attributes.uv) {
    const pos = g.attributes.position as THREE.BufferAttribute;
    const uvs = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
      uvs[i * 2] = pos.getX(i) * 1.4 + 0.5;
      uvs[i * 2 + 1] = pos.getY(i) * 1.4;
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  }
  return g;
}

function tf(x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1): THREE.Matrix4 {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz));
  m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(sx, sy, sz));
  return m;
}

/**
 * 雕塑级兵马俑基础人形素模 (Base Mesh) —— 含精细逐肢体骨骼权重，实现真实迈步与摆臂！
 */
function buildSculptedTerracottaBaseMesh(tunicColor: number, isMounted = false): THREE.BufferGeometry[] {
  const clay = 0xc9a988;
  const boot = 0x382e26;
  const belt = 0x7c2d23;
  const parts: THREE.BufferGeometry[] = [];

  if (!isMounted) {
    // 接地接触阴影 AO 薄盘（让每个兵马俑双足稳稳扎根大地，大幅增强立体感）
    parts.push(prepPart(new THREE.CylinderGeometry(0.32, 0.34, 0.02, 10), 0x262119, tf(0, 0.012, 0), BONE_BODY));
    // 左腿与左履（绕髋关节自然迈步）
    parts.push(prepPart(new THREE.CylinderGeometry(0.072, 0.056, 0.48, 8), boot, tf(-0.1, 0.28, 0), BONE_LEG_L));
    parts.push(prepPart(new THREE.BoxGeometry(0.11, 0.07, 0.21), 0x2a221c, tf(-0.1, 0.05, 0.05), BONE_LEG_L));
    // 右腿与右履（与左腿反相迈步）
    parts.push(prepPart(new THREE.CylinderGeometry(0.072, 0.056, 0.48, 8), boot, tf(0.1, 0.28, 0), BONE_LEG_R));
    parts.push(prepPart(new THREE.BoxGeometry(0.11, 0.07, 0.21), 0x2a221c, tf(0.1, 0.05, 0.05), BONE_LEG_R));
  } else {
    // 骑兵跨骑双腿：精准分跨在马腹两侧马镫位，绝不穿插马身
    parts.push(prepPart(new THREE.CylinderGeometry(0.07, 0.055, 0.42, 8), boot, tf(-0.26, 0.28, 0.04, 0.24, 0, 0.18), BONE_BODY));
    parts.push(prepPart(new THREE.CylinderGeometry(0.07, 0.055, 0.42, 8), boot, tf(0.26, 0.28, 0.04, 0.24, 0, -0.18), BONE_BODY));
    parts.push(prepPart(new THREE.BoxGeometry(0.09, 0.07, 0.18), 0x2a221c, tf(-0.29, 0.08, 0.12), BONE_BODY));
    parts.push(prepPart(new THREE.BoxGeometry(0.09, 0.07, 0.18), 0x2a221c, tf(0.29, 0.08, 0.12), BONE_BODY));
  }

  // LatheGeometry 车削流畅躯干与战袍曲线
  const bodyProfile = [
    new THREE.Vector2(0.26, 0.46),
    new THREE.Vector2(0.23, 0.62),
    new THREE.Vector2(0.19, 0.80),
    new THREE.Vector2(0.23, 0.98),
    new THREE.Vector2(0.24, 1.18),
    new THREE.Vector2(0.14, 1.29),
    new THREE.Vector2(0.07, 1.32),
  ];
  parts.push(prepPart(new THREE.LatheGeometry(bodyProfile, 12), tunicColor, tf(0, 0, 0, 0, 0, 0, 1.02, 1, 0.82), BONE_BODY));

  // 漆红革带与青铜带钩
  parts.push(prepPart(new THREE.CylinderGeometry(0.195, 0.205, 0.09, 10), belt, tf(0, 0.82, 0, 0, 0, 0, 1.05, 1, 0.84), BONE_BODY));
  parts.push(prepPart(new THREE.BoxGeometry(0.09, 0.08, 0.05), 0xd4a650, tf(0, 0.82, 0.18), BONE_BODY));

  // 脖颈与雕塑化头颅
  parts.push(prepPart(new THREE.CylinderGeometry(0.068, 0.078, 0.11, 8), clay, tf(0, 1.35, 0), BONE_BODY));
  parts.push(prepPart(new THREE.SphereGeometry(0.142, 10, 8), clay, tf(0, 1.5, 0.01, 0, 0, 0, 0.88, 1.08, 0.96), BONE_BODY));
  parts.push(prepPart(new THREE.ConeGeometry(0.032, 0.06, 4), clay, tf(0, 1.49, 0.14, Math.PI * 0.5, 0, 0), BONE_BODY));

  // 分节左臂与右臂（绑定到 BONE_ARM_L / BONE_ARM_R，行军对侧摆臂 + 交战挥械）
  parts.push(prepPart(new THREE.CylinderGeometry(0.064, 0.056, 0.28, 7), tunicColor, tf(-0.26, 1.14, 0.02, 0.25, 0, 0.34), BONE_ARM_L));
  parts.push(prepPart(new THREE.CylinderGeometry(0.052, 0.045, 0.26, 7), clay, tf(-0.31, 0.94, 0.14, 0.95, 0, 0.12), BONE_ARM_L));
  parts.push(prepPart(new THREE.CylinderGeometry(0.064, 0.056, 0.28, 7), tunicColor, tf(0.26, 1.14, 0.03, -0.35, 0, -0.28), BONE_ARM_R));
  parts.push(prepPart(new THREE.CylinderGeometry(0.052, 0.045, 0.26, 7), clay, tf(0.30, 0.98, 0.18, -1.1, 0, -0.08), BONE_ARM_R));

  return parts;
}

/** 雕塑级秦汉重甲战马（四蹄独立赋予交替奔跑骨骼权重！） */
function buildSculptedWarhorse(): THREE.BufferGeometry[] {
  const horseClay = 0x7e6248;
  const mane = 0x2c211b;
  const bronze = 0xa88240;
  const crimson = 0x992b24;
  const parts: THREE.BufferGeometry[] = [];
  // 战马接地接触阴影 AO 椭圆盘
  parts.push(prepPart(new THREE.CylinderGeometry(0.42, 0.46, 0.02, 10), 0x241e16, tf(0, 0.012, 0, 0, 0, 0, 0.85, 1, 1.38), BONE_BODY));

  parts.push(prepPart(new THREE.CapsuleGeometry(0.22, 0.62, 6, 10), horseClay, tf(0, 0.78, 0, Math.PI * 0.5, 0, 0, 0.94, 1.0, 1.08), BONE_BODY));
  parts.push(prepPart(new THREE.CylinderGeometry(0.11, 0.18, 0.54, 8), horseClay, tf(0, 1.08, 0.44, 0.55, 0, 0), BONE_BODY));
  parts.push(prepPart(new THREE.BoxGeometry(0.05, 0.48, 0.12), mane, tf(0, 1.14, 0.35, 0.55, 0, 0), BONE_BODY));
  parts.push(prepPart(new THREE.BoxGeometry(0.15, 0.16, 0.36), horseClay, tf(0, 1.29, 0.64, 0.36, 0, 0), BONE_BODY));
  parts.push(prepPart(new THREE.ConeGeometry(0.04, 0.11, 5), horseClay, tf(-0.05, 1.41, 0.54, -0.1, 0, 0.2), BONE_BODY));
  parts.push(prepPart(new THREE.ConeGeometry(0.04, 0.11, 5), horseClay, tf(0.05, 1.41, 0.54, -0.1, 0, -0.2), BONE_BODY));
  parts.push(prepPart(new THREE.BoxGeometry(0.12, 0.04, 0.28), bronze, tf(0, 1.36, 0.66, 0.36, 0, 0), BONE_BODY));
  parts.push(prepPart(new THREE.CylinderGeometry(0.24, 0.22, 0.24, 8, 1, false, -Math.PI * 0.45, Math.PI * 0.9), bronze, tf(0, 0.80, 0.38), BONE_BODY));
  parts.push(prepPart(new THREE.BoxGeometry(0.46, 0.12, 0.44), crimson, tf(0, 0.98, 0.02), BONE_BODY));
  parts.push(prepPart(new THREE.BoxGeometry(0.48, 0.26, 0.32), 0x452d22, tf(0, 0.84, 0.02), BONE_BODY));

  // 四蹄赋予前后对角驰骋相位权重（左前+右后 vs 右前+左后）
  const legSpecs: Array<[number, number, BoneTag]> = [
    [-0.14, 0.36, BONE_LEG_L],
    [0.14, 0.36, BONE_LEG_R],
    [-0.14, -0.36, BONE_LEG_R],
    [0.14, -0.36, BONE_LEG_L],
  ];
  for (const [lx, lz, tag] of legSpecs) {
    parts.push(prepPart(new THREE.CylinderGeometry(0.062, 0.042, 0.62, 7), horseClay, tf(lx, 0.32, lz), tag));
    parts.push(prepPart(new THREE.CylinderGeometry(0.052, 0.056, 0.08, 6), mane, tf(lx, 0.05, lz), tag));
  }
  parts.push(prepPart(new THREE.CylinderGeometry(0.04, 0.07, 0.48, 6), mane, tf(0, 0.72, -0.58, -0.52, 0, 0), BONE_CLOAK));
  return parts;
}

/** 5 大模块化插槽组合器 —— 高精关节动画版 */
export function buildModularTerracottaArchetype(unitClass: UnitClass | 'general'): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const bronze = 0xba924a;
  const darkIron = 0x3b4048;
  const lamellar = 0x5c4c3f;
  const wood = 0x613e24;
  const crimson = 0xa82e26;
  const jadeCloth = 0x3b5c4d;
  const terracottaTunic = unitClass === 'scout' ? 0x454d3e : unitClass === 'general' ? 0x2a221f : 0x6e5948;

  const riderYOffset = unitClass === 'cavalry' ? 0.56 : 0;
  if (unitClass === 'cavalry') {
    parts.push(...buildSculptedWarhorse());
  }

  const baseParts = buildSculptedTerracottaBaseMesh(terracottaTunic, unitClass === 'cavalry');
  if (riderYOffset > 0) {
    const lift = tf(0, riderYOffset, 0);
    for (const bp of baseParts) bp.applyMatrix4(lift);
  }
  parts.push(...baseParts);

  const y = riderYOffset;

  // 插槽 1：头冠 / 鹖冠 / 兜鍪 / 偏髻
  if (unitClass === 'general') {
    parts.push(prepPart(new THREE.SphereGeometry(0.165, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.58), bronze, tf(0, 1.56 + y, 0), BONE_BODY));
    parts.push(prepPart(new THREE.CylinderGeometry(0.17, 0.19, 0.12, 10, 1, true, Math.PI * 0.25, Math.PI * 1.5), bronze, tf(0, 1.48 + y, -0.02), BONE_BODY));
    parts.push(prepPart(new THREE.CylinderGeometry(0.03, 0.05, 0.18, 6), bronze, tf(0, 1.76 + y, 0), BONE_BODY));
    parts.push(prepPart(new THREE.ConeGeometry(0.06, 0.42, 6), crimson, tf(-0.11, 1.88 + y, -0.06, -0.35, 0, 0.42), BONE_CLOAK));
    parts.push(prepPart(new THREE.ConeGeometry(0.06, 0.42, 6), crimson, tf(0.11, 1.88 + y, -0.06, -0.35, 0, -0.42), BONE_CLOAK));
  } else if (unitClass === 'shield' || unitClass === 'cavalry') {
    parts.push(prepPart(new THREE.SphereGeometry(0.16, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.62), darkIron, tf(0, 1.55 + y, 0), BONE_BODY));
    parts.push(prepPart(new THREE.CylinderGeometry(0.16, 0.18, 0.11, 8, 1, true, Math.PI * 0.3, Math.PI * 1.4), darkIron, tf(0, 1.47 + y, -0.02), BONE_BODY));
    parts.push(prepPart(new THREE.ConeGeometry(0.055, 0.22, 6), crimson, tf(0, 1.76 + y, -0.02, -0.25, 0, 0), BONE_CLOAK));
  } else if (unitClass === 'scout') {
    parts.push(prepPart(new THREE.ConeGeometry(0.32, 0.15, 12), 0x544a35, tf(0, 1.64 + y, 0), BONE_BODY));
    parts.push(prepPart(new THREE.TorusGeometry(0.14, 0.03, 5, 10), 0x262b22, tf(0, 1.41 + y, 0.02, Math.PI * 0.5, 0, 0), BONE_BODY));
  } else {
    parts.push(prepPart(new THREE.SphereGeometry(0.148, 9, 6, 0, Math.PI * 2, 0, Math.PI * 0.52), 0x28211e, tf(0, 1.55 + y, 0), BONE_BODY));
    parts.push(prepPart(new THREE.CylinderGeometry(0.052, 0.062, 0.12, 7), 0x231d1a, tf(0.06, 1.68 + y, -0.02, 0, 0, -0.32), BONE_BODY));
    parts.push(prepPart(new THREE.TorusGeometry(0.145, 0.022, 5, 10), crimson, tf(0, 1.58 + y, 0, Math.PI * 0.5, 0, 0), BONE_BODY));
  }

  // 插槽 2：胸甲 / 鱼鳞札甲
  if (unitClass === 'general') {
    parts.push(prepPart(new THREE.CylinderGeometry(0.24, 0.21, 0.44, 10), bronze, tf(0, 1.07 + y, 0, 0, 0, 0, 1.05, 1, 0.85), BONE_BODY));
    parts.push(prepPart(new THREE.CylinderGeometry(0.095, 0.095, 0.04, 12), 0xe8c776, tf(0, 1.12 + y, 0.21, Math.PI * 0.5, 0, 0), BONE_BODY));
    parts.push(prepPart(new THREE.BoxGeometry(0.38, 0.26, 0.06), bronze, tf(0, 0.67 + y, 0.2, -0.14, 0, 0), BONE_BODY));
    parts.push(prepPart(new THREE.BoxGeometry(0.38, 0.26, 0.06), bronze, tf(0, 0.67 + y, -0.2, 0.14, 0, 0), BONE_BODY));
  } else if (unitClass === 'shield' || unitClass === 'spear' || unitClass === 'cavalry') {
    parts.push(prepPart(new THREE.CylinderGeometry(0.225, 0.20, 0.43, 10), lamellar, tf(0, 1.07 + y, 0, 0, 0, 0, 1.04, 1, 0.85), BONE_BODY));
    parts.push(prepPart(new THREE.BoxGeometry(0.32, 0.22, 0.05), bronze, tf(0, 0.70 + y, 0.19, -0.14, 0, 0), BONE_BODY));
  } else if (unitClass === 'archer') {
    parts.push(prepPart(new THREE.CylinderGeometry(0.21, 0.19, 0.36, 9), 0x6b513c, tf(0, 1.09 + y, 0, 0, 0, 0, 1.02, 1, 0.82), BONE_BODY));
  }

  // 插槽 3：曲线披膊肩甲
  if (unitClass === 'general') {
    parts.push(prepPart(new THREE.SphereGeometry(0.155, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.65), bronze, tf(-0.28, 1.24 + y, 0, 0, 0, 0.42), BONE_BODY));
    parts.push(prepPart(new THREE.SphereGeometry(0.155, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.65), bronze, tf(0.28, 1.24 + y, 0, 0, 0, -0.42), BONE_BODY));
  } else if (unitClass === 'shield' || unitClass === 'spear' || unitClass === 'cavalry') {
    parts.push(prepPart(new THREE.CylinderGeometry(0.11, 0.14, 0.18, 7), lamellar, tf(-0.27, 1.20 + y, 0, 0, 0, 0.38), BONE_BODY));
    parts.push(prepPart(new THREE.CylinderGeometry(0.11, 0.14, 0.18, 7), lamellar, tf(0.27, 1.20 + y, 0, 0, 0, -0.38), BONE_BODY));
  }

  // 插槽 4：精细秦汉兵器与弧面曲盾（分别绑定到左右手骨骼权重！）
  if (unitClass === 'shield') {
    parts.push(prepPart(new THREE.CylinderGeometry(0.42, 0.42, 0.86, 8, 1, true, -0.58, 1.16), 0x262321, tf(-0.24, 0.96 + y, 0.08, 0, -0.42, 0), BONE_ARM_L));
    parts.push(prepPart(new THREE.SphereGeometry(0.095, 8, 6), bronze, tf(-0.41, 0.96 + y, 0.46), BONE_ARM_L));
    parts.push(prepPart(new THREE.BoxGeometry(0.035, 0.78, 0.085), 0xd4be8a, tf(0.33, 1.26 + y, 0.28, 0.38, 0, 0), BONE_ARM_R));
    parts.push(prepPart(new THREE.TorusGeometry(0.04, 0.014, 5, 8), bronze, tf(0.33, 0.88 + y, 0.12), BONE_ARM_R));
  } else if (unitClass === 'spear') {
    parts.push(prepPart(new THREE.CylinderGeometry(0.024, 0.028, 2.55, 6), wood, tf(0.30, 1.44 + y, 0.19, 0.24, 0, 0), BONE_ARM_R));
    parts.push(prepPart(new THREE.ConeGeometry(0.055, 0.38, 4), 0xdcc58c, tf(0.30, 2.74 + y, 0.50, 0.24, 0, 0), BONE_ARM_R));
    parts.push(prepPart(new THREE.BoxGeometry(0.03, 0.07, 0.32), 0xdcc58c, tf(0.30, 2.46 + y, 0.54, 0.24, 0, 0), BONE_ARM_R));
    parts.push(prepPart(new THREE.ConeGeometry(0.075, 0.18, 6), crimson, tf(0.30, 2.38 + y, 0.42, 0.24 + Math.PI, 0, 0), BONE_ARM_R));
  } else if (unitClass === 'archer') {
    parts.push(prepPart(new THREE.BoxGeometry(0.065, 0.08, 0.68), wood, tf(0.14, 1.12 + y, 0.38), BONE_ARM_R));
    parts.push(prepPart(new THREE.TorusGeometry(0.38, 0.028, 5, 10, Math.PI * 0.72), 0x8f6b41, tf(0.14, 1.14 + y, 0.34, Math.PI * 0.5, 0, -Math.PI * 0.36), BONE_ARM_R));
    parts.push(prepPart(new THREE.CylinderGeometry(0.075, 0.065, 0.48, 7), 0x5c3a21, tf(-0.15, 1.14 + y, -0.21, 0.22, 0, 0.3), BONE_BODY));
  } else if (unitClass === 'cavalry') {
    parts.push(prepPart(new THREE.CylinderGeometry(0.028, 0.032, 2.75, 6), wood, tf(0.34, 1.24 + y, 0.48, 0.94, 0, 0), BONE_ARM_R));
    parts.push(prepPart(new THREE.ConeGeometry(0.062, 0.42, 4), 0xe3cf9e, tf(0.34, 2.12 + y, 1.72, 0.94, 0, 0), BONE_ARM_R));
    parts.push(prepPart(new THREE.ConeGeometry(0.08, 0.22, 6), crimson, tf(0.34, 1.94 + y, 1.46, 0.94 + Math.PI, 0, 0), BONE_ARM_R));
  } else if (unitClass === 'scout') {
    parts.push(prepPart(new THREE.BoxGeometry(0.038, 0.52, 0.07), 0xd4dbe0, tf(0.30, 1.02 + y, 0.3, 0.65, 0, 0), BONE_ARM_R));
    parts.push(prepPart(new THREE.CylinderGeometry(0.065, 0.065, 0.48, 7), 0x8c4a2b, tf(0, 1.14 + y, -0.22, 0, 0, 0.38), BONE_BODY));
  } else {
    parts.push(prepPart(new THREE.CylinderGeometry(0.032, 0.034, 2.78, 7), 0x4a2918, tf(0.36, 1.54 + y, 0.18, 0.14, 0, 0), BONE_ARM_R));
    parts.push(prepPart(new THREE.ConeGeometry(0.072, 0.48, 4), 0xf5d98a, tf(0.36, 3.0 + y, 0.38, 0.14, 0, 0), BONE_ARM_R));
    parts.push(prepPart(new THREE.TorusGeometry(0.16, 0.032, 5, 8, Math.PI), 0xf5d98a, tf(0.36, 2.62 + y, 0.46, 0.14, Math.PI * 0.5, 0), BONE_ARM_R));
    parts.push(prepPart(new THREE.ConeGeometry(0.09, 0.24, 6), crimson, tf(0.36, 2.48 + y, 0.32, 0.14 + Math.PI, 0, 0), BONE_ARM_R));
  }

  // 插槽 5：弧面飘逸披风（绑定到 BONE_CLOAK，随风自然律动）
  if (unitClass === 'general' || unitClass === 'cavalry') {
    const cloakCol = unitClass === 'general' ? crimson : 0x3b2c26;
    parts.push(prepPart(new THREE.CylinderGeometry(0.24, 0.42, 1.12, 8, 3, true, Math.PI * 0.65, Math.PI * 0.7), cloakCol, tf(0, 0.80 + y, -0.06, 0.14, 0, 0), BONE_CLOAK));
  } else if (unitClass === 'scout') {
    parts.push(prepPart(new THREE.CylinderGeometry(0.22, 0.34, 0.72, 7, 2, true, Math.PI * 0.68, Math.PI * 0.64), jadeCloth, tf(0, 0.94 + y, -0.06, 0.18, 0, 0), BONE_CLOAK));
  }

  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (!merged) throw new Error(`Failed to build articulated terracotta mesh for ${unitClass}`);
  merged.computeBoundingSphere();
  return merged;
}

/**
 * 3A 兵种差异化打斗 + 关节融合 GPU VAT 顶点着色器材质
 * combatStyle:
 *   0 = 刀盾（举盾前顶 + 环首刀斜劈蓄力斩）
 *   1 = 长矛/戈（双节拍蓄力后拉 -> 爆发挺身前刺）
 *   2 = 强弩（半跪稳身瞄准 + 击发瞬间后坐力微震）
 *   3 = 铁骑（战马跃步冲锋 + 长槊前刺）
 *   4 = 斥候（灵动低身侧步快刃突袭）
 *   5 = 名将（大开大合横扫画戟 + 战袍翻飞）
 */
export function createTerracottaVATMaterial(
  uTime: { value: number },
  combatStyle: number = 1
): THREE.MeshStandardMaterial {
  const pbr = textureFactory.getTerracottaArmorPBR();
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: pbr.map,
    bumpMap: pbr.bumpMap,
    bumpScale: 0.055,
    roughness: 0.56,
    metalness: 0.34,
  });

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uTime;
    shader.uniforms.uCombatStyle = { value: combatStyle };
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         attribute vec4 aBone; // x=sideSign(-1/1), y=legWeight, z=armWeight, w=cloakWeight
         attribute vec4 aAnim; // x=phase, y=moveBlend(0..1), z=combatBlend(0..1), w=hitFlash + stealthFlag(>=1.5)
         uniform float uTime;
         uniform float uCombatStyle;
         varying float vHitFlash;
         varying float vStealth;

         vec3 rotXAround(vec3 p, float pivotY, float angle) {
           float c = cos(angle);
           float s = sin(angle);
           float dy = p.y - pivotY;
           float dz = p.z;
           return vec3(p.x, pivotY + dy * c - dz * s, dy * s + dz * c);
         }
         vec3 rotYAround(vec3 p, float angle) {
           float c = cos(angle);
           float s = sin(angle);
           return vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c);
         }`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         float phase = aAnim.x;
         float moveW = clamp(aAnim.y, 0.0, 1.0);
         float combatW = clamp(aAnim.z, 0.0, 1.0);
         vStealth = step(1.5, aAnim.w);
         vHitFlash = fract(aAnim.w);

         float walkCycle = uTime * 6.8 + phase;
         // 非对称双节拍攻击周期（慢蓄力 -> 爆发挥刺 -> 回防，远比纯正弦波真实！）
         float rawC = fract((uTime * 1.35 + phase * 0.17));
         float windup = smoothstep(0.0, 0.42, rawC);
         float strikeBurst = smoothstep(0.42, 0.56, rawC) * (1.0 - smoothstep(0.58, 0.92, rawC));
         float recoilKick = smoothstep(0.48, 0.56, rawC) * (1.0 - smoothstep(0.56, 0.78, rawC));

         // 1. 待机呼吸
         float breathe = sin(uTime * 2.2 + phase) * 0.014 * smoothstep(0.6, 1.4, transformed.y);
         transformed.y += breathe * (1.0 - moveW) * (1.0 - combatW);

         // 2. 真实关节迈步（含交战弓步跨前）
         if (aBone.y > 0.5) {
           float strideMul = uCombatStyle > 2.5 && uCombatStyle < 3.5 ? 0.62 : 0.46;
           float legSwing = sin(walkCycle) * strideMul * aBone.x * moveW;
           // 交战时弓步蹬地发力
           float combatStance = (aBone.x * 0.24 + strikeBurst * 0.22 * aBone.x) * combatW;
           transformed = rotXAround(transformed, 0.56, legSwing + combatStance);
           float footLift = max(0.0, cos(walkCycle) * aBone.x) * 0.075 * moveW * (1.0 - smoothstep(0.05, 0.45, transformed.y));
           transformed.y += footLift;
         }

         // 3. 兵种差异化打斗动作（矛刺 / 盾劈 / 弩射 / 骑冲 / 帅戟横扫）
         if (aBone.z > 0.5) {
           float armWalk = -sin(walkCycle) * 0.30 * aBone.x * moveW * (1.0 - combatW);
           float armCombatPitch = 0.0;
           float armCombatYaw = 0.0;
           float thrustZ = 0.0;

           if (uCombatStyle < 0.5) {
             // 刀盾：左手举盾前压，右手环首刀高举蓄力斜劈
             if (aBone.x > 0.0) {
               armCombatPitch = (windup * 0.55 - strikeBurst * 1.45) * combatW;
               armCombatYaw = (windup * 0.28 - strikeBurst * 0.55) * combatW;
               thrustZ = strikeBurst * 0.24 * combatW;
             } else {
               armCombatPitch = (-0.25 - strikeBurst * 0.25) * combatW;
               thrustZ = (0.14 + strikeBurst * 0.16) * combatW;
             }
           } else if (uCombatStyle < 1.5) {
             // 秦戈长矛：蓄力后收 -> 猛力前挺突刺
             if (aBone.x > 0.0) {
               armCombatPitch = (windup * 0.18 - strikeBurst * 0.52) * combatW;
               thrustZ = (-windup * 0.16 + strikeBurst * 0.54) * combatW;
             }
           } else if (uCombatStyle < 2.5) {
             // 大秦强弩：平举稳定瞄准 -> 发射瞬间干脆后坐微抬
             armCombatPitch = (-0.22 + recoilKick * 0.26) * combatW;
             thrustZ = (-recoilKick * 0.14) * combatW;
           } else if (uCombatStyle < 3.5) {
             // 虎贲铁骑：长槊平端前冲突刺
             if (aBone.x > 0.0) {
               armCombatPitch = (-0.32 - strikeBurst * 0.36) * combatW;
               thrustZ = strikeBurst * 0.42 * combatW;
             }
           } else if (uCombatStyle < 4.5) {
             // 斥候：快速连斩突袭
             float fastSlash = sin(uTime * 14.0 + phase);
             armCombatPitch = (-0.4 + fastSlash * 0.55 * aBone.x) * combatW;
             thrustZ = max(0.0, fastSlash) * 0.24 * combatW;
           } else {
             // 名将：画戟横扫千军
             if (aBone.x > 0.0) {
               armCombatPitch = (windup * 0.48 - strikeBurst * 1.25) * combatW;
               armCombatYaw = (windup * 0.65 - strikeBurst * 1.35) * combatW;
               thrustZ = strikeBurst * 0.34 * combatW;
             }
           }

           transformed = rotXAround(transformed, 1.18, armWalk + armCombatPitch);
           transformed = rotYAround(transformed, armCombatYaw);
           transformed.z += thrustZ;
         }

         // 4. 躯干协同发力扭转 + 步态重心起伏 + 受击后仰僵直
         float torsoBob = abs(cos(walkCycle)) * 0.045 * moveW;
         transformed.y += torsoBob;
         if (transformed.y > 0.55) {
           float hW = smoothstep(0.55, 1.45, transformed.y);
           // 行军自然前倾
           transformed.z += hW * 0.08 * moveW;
           // 交战出招扭腰送肩
           float combatTwist = (windup * 0.22 - strikeBurst * 0.38) * combatW * hW;
           transformed = rotYAround(transformed, combatTwist);
           // 强弩手交战微微半蹲压低重心
           if (uCombatStyle > 1.5 && uCombatStyle < 2.5) {
             transformed.y -= 0.14 * combatW * hW;
           }
           // 受击反馈：真实后仰退缩
           transformed.z -= vHitFlash * 0.22 * hW;
         }

         // 5. 密林潜行伏低身姿
         if (vStealth > 0.5) {
           transformed.y *= 0.78;
           transformed.z += smoothstep(0.5, 1.4, transformed.y) * 0.12;
         }

         // 6. 披风与红缨随风与挥戟剧烈翻涌
         if (aBone.w > 0.5) {
           float windAmp = 0.055 + moveW * 0.09 + combatW * 0.12;
           float w1 = sin(uTime * (4.6 + moveW * 3.4 + combatW * 4.5) + phase + transformed.y * 3.1);
           transformed.x += w1 * windAmp;
           transformed.z -= (0.04 + moveW * 0.13 + strikeBurst * 0.14 * combatW) * smoothstep(1.2, 0.25, transformed.y);
         }`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         varying float vHitFlash;
         varying float vStealth;`
      )
      .replace(
        '#include <dithering_fragment>',
        `if (vHitFlash > 0.05) {
           gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(1.2, 0.45, 0.2), vHitFlash * 0.65);
         }
         if (vStealth > 0.5) {
           gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.14, 0.36, 0.26), 0.38);
         }
         #include <dithering_fragment>`
      );
  };

  return mat;
}

/** 创建带云雷金框与单字姓氏书法的 3D 将旗纹理 */
const bannerTexCache = new Map<string, THREE.CanvasTexture>();
export function getGeneralBannerTexture(surname: string, faction: FactionId, isDecoy = false): THREE.CanvasTexture {
  const key = `${surname}_${faction}_${isDecoy ? 1 : 0}`;
  const cached = bannerTexCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 240;
  const ctx = canvas.getContext('2d')!;
  const fColor = FACTION_COLORS[faction].css;

  ctx.clearRect(0, 0, 160, 240);
  const grad = ctx.createLinearGradient(0, 14, 160, 220);
  grad.addColorStop(0, isDecoy ? '#6b4280' : fColor);
  grad.addColorStop(1, '#1a1410');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(18, 16);
  ctx.lineTo(142, 16);
  ctx.lineTo(142, 212);
  ctx.lineTo(80, 182);
  ctx.lineTo(18, 212);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#f3d485';
  ctx.lineWidth = 6;
  ctx.stroke();

  ctx.strokeStyle = 'rgba(243, 212, 133, 0.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(28, 28, 104, 132);

  ctx.fillStyle = 'rgba(18, 13, 10, 0.45)';
  ctx.beginPath();
  ctx.arc(80, 94, 42, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#e8c166';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.fillStyle = '#fff5da';
  ctx.font = 'bold 62px "STKaiti", "KaiTi", "SimSun", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,0.9)';
  ctx.shadowBlur = 8;
  ctx.fillText(isDecoy ? '疑' : surname, 80, 96);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  bannerTexCache.set(key, tex);
  return tex;
}

/** 秦汉重檐飞檐殿顶（含筒瓦 PBR + 斗拱阴影檐底 + 鎏金正脊鸱吻） */
function buildCurvedImperialRoof(width: number, depth: number, height: number, roofMat: THREE.Material, goldMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  // 深色斗拱挑檐底座
  const bracket = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.78, height * 0.16, depth * 0.78),
    new THREE.MeshStandardMaterial({ color: 0x3b1d14, roughness: 0.85 })
  );
  bracket.position.y = height * 0.06;
  g.add(bracket);

  const eave = new THREE.Mesh(new THREE.CylinderGeometry(width * 0.42, width * 0.74, height * 0.54, 4), roofMat);
  eave.rotation.y = Math.PI / 4;
  eave.scale.set(1, 1, depth / width);
  eave.position.y = height * 0.32;
  eave.castShadow = true;
  g.add(eave);

  const upper = new THREE.Mesh(new THREE.CylinderGeometry(width * 0.08, width * 0.44, height * 0.55, 4), roofMat);
  upper.rotation.y = Math.PI / 4;
  upper.scale.set(1, 1, depth / width);
  upper.position.y = height * 0.82;
  upper.castShadow = true;
  g.add(upper);

  const ridge = new THREE.Mesh(new THREE.BoxGeometry(width * 0.38, 0.18, 0.18), goldMat);
  ridge.position.y = height * 1.08;
  g.add(ridge);

  // 两端翘首鸱吻兽饰
  for (const sx of [-width * 0.19, width * 0.19]) {
    const chiwen = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.34, 4), goldMat);
    chiwen.position.set(sx, height * 1.2, 0);
    g.add(chiwen);
  }
  return g;
}

/** 构建 3A 秦汉王城（收分夯土台、马面敌台、真实垛口、瓮城拱门、重檐角楼、发光烽火盆与包铁铆钉演化） */
export function buildFortifiedCityMesh(faction: FactionId, isCapital: boolean, wallLevel: number): THREE.Group {
  const group = new THREE.Group();
  const scale = isCapital ? 1.28 : 1.02;
  const isIron = wallLevel >= 3;

  const wallPBR = textureFactory.getCityWallPBR(isIron);
  const roofTint = faction === 'player' ? 0x262322 : FACTION_COLORS[faction].hex;
  const roofPBR = textureFactory.getTileRoofPBR(roofTint);

  const wallMat = new THREE.MeshStandardMaterial({
    map: wallPBR.map,
    bumpMap: wallPBR.bumpMap,
    bumpScale: 0.2,
    color: isIron ? 0x8e959e : 0xcbbba2,
    roughness: isIron ? 0.45 : 0.9,
    metalness: isIron ? 0.52 : 0.05,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    map: roofPBR.map,
    bumpMap: roofPBR.bumpMap,
    bumpScale: 0.12,
    roughness: 0.58,
    metalness: 0.16,
  });
  const timberMat = new THREE.MeshStandardMaterial({ color: 0x4d2519, roughness: 0.76 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xa88240, roughness: 0.38, metalness: 0.74 });
  const ironBandMat = new THREE.MeshStandardMaterial({ color: 0x30363f, roughness: 0.32, metalness: 0.84 });
  const emberMat = new THREE.MeshBasicMaterial({ color: 0xff8c33 });
  const flagMat = new THREE.MeshStandardMaterial({
    color: faction === 'player' ? 0xb53226 : FACTION_COLORS[faction].hex,
    roughness: 0.7,
    side: THREE.DoubleSide,
  });

  // 0. 城池周围压实黄土石基护地环（消除城墙直插草地的违和感）
  const apron = new THREE.Mesh(
    new THREE.CylinderGeometry(9.6 * scale, 10.6 * scale, 0.28, 8),
    new THREE.MeshStandardMaterial({ color: 0x5c4f3d, roughness: 0.94 })
  );
  apron.position.y = 0.14;
  apron.receiveShadow = true;
  group.add(apron);

  // 1. 收分梯形夯土巨台 + 青石护城石阶
  const mound = new THREE.Mesh(new THREE.CylinderGeometry(7.3 * scale, 8.9 * scale, 1.55, 4), wallMat);
  mound.rotation.y = Math.PI / 4;
  mound.position.y = 0.77;
  mound.receiveShadow = true;
  mound.castShadow = true;
  group.add(mound);

  // 2. 四面厚重城墙 + 凸出【马面】防御敌台 + 真实城垛
  const wallH = (2.3 + wallLevel * 0.24) * scale;
  const wallLen = 9.8 * scale;
  const wallThick = 1.25 * scale;
  const half = wallLen / 2;

  const wallSpecs: Array<[number, number, number, number, boolean]> = [
    [0, half, wallLen, wallThick, true],
    [0, -half, wallLen, wallThick, true],
    [half, 0, wallThick, wallLen, false],
    [-half, 0, wallThick, wallLen, false],
  ];

  for (const [wx, wz, sx, sz, horiz] of wallSpecs) {
    const wMesh = new THREE.Mesh(new THREE.BoxGeometry(sx, wallH, sz), wallMat);
    wMesh.position.set(wx, 1.48 + wallH / 2, wz);
    wMesh.castShadow = true;
    wMesh.receiveShadow = true;
    group.add(wMesh);

    // 凸出城墙的【马面】侧防敌台（中国古代城防标志结构，消除单调平面感）
    if (!(horiz && wz > 0)) {
      const bastion = new THREE.Mesh(new THREE.BoxGeometry(1.9 * scale, wallH + 0.35, 1.65 * scale), wallMat);
      if (!horiz) bastion.rotation.y = Math.PI / 2;
      bastion.position.set(
        horiz ? 0 : wx + (wx > 0 ? 0.65 * scale : -0.65 * scale),
        1.48 + (wallH + 0.35) / 2,
        horiz ? wz - 0.65 * scale : 0
      );
      bastion.castShadow = true;
      group.add(bastion);
    }

    const merlonCount = 7;
    for (let m = 0; m < merlonCount; m++) {
      const t = (m / (merlonCount - 1) - 0.5) * (wallLen * 0.78);
      const mx = horiz ? t : wx + (wx > 0 ? 0.35 : -0.35);
      const mz = horiz ? wz + (wz > 0 ? 0.35 : -0.35) : t;
      const merlon = new THREE.Mesh(new THREE.BoxGeometry(0.65 * scale, 0.48 * scale, 0.42 * scale), wallMat);
      if (!horiz) merlon.rotation.y = Math.PI / 2;
      merlon.position.set(mx, 1.48 + wallH + 0.24 * scale, mz);
      group.add(merlon);
    }

    if (isIron) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(sx * 1.03, 0.38, sz * 1.03), ironBandMat);
      beam.position.set(wx, 1.48 + wallH * 0.72, wz);
      group.add(beam);
    }
  }

  // 3. 正南瓮城拱门楼与朱漆铜钉大门
  const gateHouse = new THREE.Mesh(new THREE.BoxGeometry(3.2 * scale, wallH + 1.65, 2.3 * scale), wallMat);
  gateHouse.position.set(0, 1.48 + (wallH + 1.65) / 2, half + 0.5 * scale);
  gateHouse.castShadow = true;
  group.add(gateHouse);

  const gateDoor = new THREE.Mesh(new THREE.BoxGeometry(1.65 * scale, 1.9 * scale, 0.26), timberMat);
  gateDoor.position.set(0, 1.48 + 0.95 * scale, half + 1.65 * scale);
  group.add(gateDoor);

  const gateRoof = buildCurvedImperialRoof(3.9 * scale, 2.9 * scale, 1.65 * scale, roofMat, goldMat);
  gateRoof.position.set(0, 1.48 + wallH + 1.6, half + 0.5 * scale);
  group.add(gateRoof);

  for (const side of [-1.28, 1.28]) {
    const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.28 * scale, 8, 6), emberMat);
    lantern.position.set(side * scale, 1.48 + wallH + 0.7, half + 1.72 * scale);
    group.add(lantern);
  }

  // 4. 四角重檐望楼与角楼烽火
  const corners: Array<[number, number]> = [
    [-half, -half],
    [half, -half],
    [-half, half],
    [half, half],
  ];
  for (const [cx, cz] of corners) {
    const tower = new THREE.Mesh(new THREE.BoxGeometry(2.15 * scale, wallH + 1.9, 2.15 * scale), wallMat);
    tower.position.set(cx, 1.48 + (wallH + 1.9) / 2, cz);
    tower.castShadow = true;
    group.add(tower);

    const gallery = new THREE.Mesh(new THREE.BoxGeometry(1.88 * scale, 0.88 * scale, 1.88 * scale), timberMat);
    gallery.position.set(cx, 1.48 + wallH + 2.25, cz);
    group.add(gallery);

    const tRoof = buildCurvedImperialRoof(2.8 * scale, 2.8 * scale, 1.5 * scale, roofMat, goldMat);
    tRoof.position.set(cx, 1.48 + wallH + 2.68, cz);
    group.add(tRoof);

    const fire = new THREE.Mesh(new THREE.OctahedronGeometry(0.26 * scale, 0), emberMat);
    fire.position.set(cx, 1.48 + wallH + 4.45, cz);
    group.add(fire);

    // 角楼军旗旗杆与飘扬锦旗
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.8 * scale, 5), timberMat);
    pole.position.set(cx * 0.86, 1.48 + wallH + 3.6, cz * 0.86);
    group.add(pole);
    const pennant = new THREE.Mesh(new THREE.PlaneGeometry(1.15 * scale, 0.65 * scale), flagMat);
    pennant.position.set(cx * 0.86 + 0.58 * scale, 1.48 + wallH + 4.5, cz * 0.86);
    group.add(pennant);
  }

  // 5. 中央高台重檐王宫主殿
  const terrace = new THREE.Mesh(new THREE.BoxGeometry(5.6 * scale, 1.35 * scale, 4.8 * scale), wallMat);
  terrace.position.set(0, 1.48 + 0.67 * scale, -0.3 * scale);
  terrace.castShadow = true;
  group.add(terrace);

  const stairs = new THREE.Mesh(new THREE.BoxGeometry(1.8 * scale, 1.2 * scale, 1.4 * scale), wallMat);
  stairs.position.set(0, 1.48 + 0.55 * scale, 2.45 * scale);
  group.add(stairs);

  const hall = new THREE.Mesh(new THREE.BoxGeometry(4.4 * scale, 2.3 * scale, 3.6 * scale), timberMat);
  hall.position.set(0, 1.48 + 1.35 * scale + 1.15 * scale, -0.3 * scale);
  hall.castShadow = true;
  group.add(hall);

  const mainRoof = buildCurvedImperialRoof(5.8 * scale, 5.0 * scale, 2.4 * scale, roofMat, goldMat);
  mainRoof.position.set(0, 1.48 + 3.6 * scale, -0.3 * scale);
  group.add(mainRoof);

  const shieldMesh = new THREE.Mesh(
    new THREE.SphereGeometry(7.8 * scale, 24, 16),
    new THREE.MeshBasicMaterial({ color: 0x66d4ff, transparent: true, opacity: 0.24, wireframe: true })
  );
  shieldMesh.position.y = 2.8;
  shieldMesh.visible = false;
  shieldMesh.name = 'protectionShield';
  group.add(shieldMesh);

  return group;
}

/** 函谷关双塔雄关城楼 */
export function buildPassGatehouseMesh(): THREE.Group {
  const g = new THREE.Group();
  const wallPBR = textureFactory.getCityWallPBR(false);
  const roofPBR = textureFactory.getTileRoofPBR(0x282522);
  const stone = new THREE.MeshStandardMaterial({ map: wallPBR.map, bumpMap: wallPBR.bumpMap, bumpScale: 0.18, color: 0xcabaa0, roughness: 0.88 });
  const roof = new THREE.MeshStandardMaterial({ map: roofPBR.map, bumpMap: roofPBR.bumpMap, bumpScale: 0.1, roughness: 0.62 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xdba94c, metalness: 0.72, roughness: 0.35 });
  const fireMat = new THREE.MeshBasicMaterial({ color: 0xff852b });

  for (const side of [-5.2, 5.2]) {
    const tower = new THREE.Mesh(new THREE.BoxGeometry(3.4, 5.6, 5.2), stone);
    tower.position.set(0, 2.8, side);
    tower.castShadow = true;
    g.add(tower);

    const tRoof = buildCurvedImperialRoof(4.2, 5.8, 1.7, roof, gold);
    tRoof.position.set(0, 5.6, side);
    g.add(tRoof);

    const brazier = new THREE.Mesh(new THREE.OctahedronGeometry(0.38, 0), fireMat);
    brazier.position.set(0, 7.6, side);
    g.add(brazier);
  }

  const bridge = new THREE.Mesh(new THREE.BoxGeometry(3.0, 2.2, 5.6), stone);
  bridge.position.set(0, 4.1, 0);
  bridge.castShadow = true;
  g.add(bridge);

  const mainHall = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.8, 4.8), new THREE.MeshStandardMaterial({ color: 0x5a271c, roughness: 0.75 }));
  mainHall.position.set(0, 6.0, 0);
  g.add(mainHall);

  const centerRoof = buildCurvedImperialRoof(3.8, 6.0, 1.9, roof, gold);
  centerRoof.position.set(0, 6.9, 0);
  g.add(centerRoof);
  return g;
}

/** 赤壁古渡浮桥与栈道码头 */
export function buildFordBridgeMesh(): THREE.Group {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x69472b, roughness: 0.85 });
  const rope = new THREE.MeshStandardMaterial({ color: 0x9c8256, roughness: 0.9 });
  const fireMat = new THREE.MeshBasicMaterial({ color: 0xff9438 });

  for (let i = -3; i <= 3; i++) {
    const plank = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.25, 4.6), wood);
    plank.position.set(i * 1.95, 0.28 + Math.cos(i * 0.3) * 0.22, 0);
    plank.castShadow = true;
    g.add(plank);

    const boat = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.45, 5.4), new THREE.MeshStandardMaterial({ color: 0x452d1c, roughness: 0.88 }));
    boat.position.set(i * 1.95, 0.02, 0);
    g.add(boat);
  }

  for (const endX of [-7.4, 7.4]) {
    for (const sideZ of [-2.1, 2.1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 2.4, 6), wood);
      post.position.set(endX, 1.1, sideZ);
      g.add(post);
      const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.24, 6, 5), fireMat);
      lantern.position.set(endX, 2.45, sideZ);
      g.add(lantern);
    }
  }
  const railL = new THREE.Mesh(new THREE.BoxGeometry(14.8, 0.14, 0.14), rope);
  railL.position.set(0, 1.05, 2.1);
  g.add(railL);
  const railR = railL.clone();
  railR.position.z = -2.1;
  g.add(railR);
  return g;
}

/** 3A 环境资产 1：雕塑级苍翠水墨古松（曲干 + 五层错落针叶） */
export function buildInkPineGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  parts.push(prepPart(new THREE.CylinderGeometry(0.11, 0.22, 1.85, 6), 0x473324, tf(0, 0.9, 0, 0.06, 0, 0.05)));
  parts.push(prepPart(new THREE.ConeGeometry(1.42, 1.45, 7), 0x173728, tf(0.14, 2.0, 0.06)));
  parts.push(prepPart(new THREE.ConeGeometry(1.16, 1.35, 7), 0x1e4734, tf(-0.14, 2.74, -0.08)));
  parts.push(prepPart(new THREE.ConeGeometry(0.92, 1.25, 7), 0x25563e, tf(0.08, 3.4, 0.04)));
  parts.push(prepPart(new THREE.ConeGeometry(0.60, 1.05, 7), 0x2f694b, tf(0, 4.05, 0)));
  const merged = mergeGeometries(parts, false)!;
  for (const p of parts) p.dispose();
  return merged;
}

/** 3A 环境资产 2：秋韵金柏/枫林乔木（丰富山水色彩层次，告别单一绿圆锥！） */
export function buildAutumnCypressGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  parts.push(prepPart(new THREE.CylinderGeometry(0.10, 0.18, 1.9, 6), 0x4f3929, tf(0, 0.92, 0, -0.05, 0, 0.06)));
  parts.push(prepPart(new THREE.DodecahedronGeometry(1.05, 0), 0x8f6b2e, tf(0.15, 2.25, 0.1, 0, 0, 0, 1.15, 0.78, 1.08)));
  parts.push(prepPart(new THREE.DodecahedronGeometry(0.88, 0), 0xb57b2d, tf(-0.35, 2.75, -0.18, 0, 0, 0, 1.05, 0.74, 1.0)));
  parts.push(prepPart(new THREE.DodecahedronGeometry(0.72, 0), 0xa84c2b, tf(0.28, 3.15, -0.08, 0, 0, 0, 0.95, 0.72, 0.92)));
  const merged = mergeGeometries(parts, false)!;
  for (const p of parts) p.dispose();
  return merged;
}

/** 3A 环境资产 3：青绿山水峭壁奇石群（散布于山脊、峡谷、河岸，大幅增强地貌真实感） */
export function buildSculptedBoulderGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  parts.push(prepPart(new THREE.DodecahedronGeometry(1.35, 0), 0x525758, tf(0, 0.65, 0, 0.2, 0.5, 0.1, 1.25, 0.85, 1.05)));
  parts.push(prepPart(new THREE.DodecahedronGeometry(0.95, 0), 0x62655e, tf(0.85, 0.42, 0.45, 0.4, 1.1, 0, 1.1, 0.72, 0.9)));
  parts.push(prepPart(new THREE.DodecahedronGeometry(0.78, 0), 0x464e4d, tf(-0.72, 0.35, -0.4, -0.3, 0.8, 0.2, 1.0, 0.65, 1.15)));
  const merged = mergeGeometries(parts, false)!;
  for (const p of parts) p.dispose();
  return merged;
}

/** 3A 环境资产 4：关中盆地秦汉村舍与屯田谷仓（赋予盆地农耕烟火气） */
export function buildVillageHutGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  // 夯土农舍墙体 + 茅草/灰瓦双坡顶 + 圆形囤粮仓
  parts.push(prepPart(new THREE.BoxGeometry(1.75, 1.05, 1.35), 0x9c8b72, tf(0, 0.52, 0)));
  parts.push(prepPart(new THREE.ConeGeometry(1.45, 0.88, 4), 0x524638, tf(0, 1.48, 0, 0, Math.PI * 0.25, 0, 1.15, 1, 0.92)));
  parts.push(prepPart(new THREE.CylinderGeometry(0.55, 0.58, 0.95, 8), 0xa89578, tf(1.55, 0.47, 0.35)));
  parts.push(prepPart(new THREE.ConeGeometry(0.72, 0.55, 8), 0x7d6844, tf(1.55, 1.22, 0.35)));
  const merged = mergeGeometries(parts, false)!;
  for (const p of parts) p.dispose();
  return merged;
}

/** 3A 环境资产 6：Acerola / GrassSystemThreeJS 风格多叶弧形草簇（暖阳青绿草海，自然融入关中大地） */
export function buildGrassTuftGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const blades: Array<[number, number, number, number, number, number]> = [
    [0, 0, 0.14, 0.08, 0.62, 0x6b7f44],
    [0.18, 0.14, -0.22, 0.18, 0.54, 0x7d8f4e],
    [-0.17, 0.12, 0.24, -0.16, 0.58, 0x5d723c],
    [0.08, -0.18, -0.14, 0.26, 0.50, 0x8f9954],
    [-0.12, -0.14, 0.18, -0.22, 0.46, 0x738448],
    [0.24, -0.05, -0.26, 0.12, 0.44, 0x979c58],
  ];
  for (const [bx, bz, rx, rz, h, col] of blades) {
    parts.push(prepPart(new THREE.ConeGeometry(0.085, h, 3), col, tf(bx, h * 0.44, bz, rx, bx * 5, rz)));
  }
  const merged = mergeGeometries(parts, false)!;
  for (const p of parts) p.dispose();
  return merged;
}

/** 3A 环境资产 7：秦汉双轮辎重马车（替代原先纯色方块商队，精细车轮/木轭/编蓬/拉车战马） */
export function buildSupplyCaravanMesh(isPlayer: boolean): THREE.Group {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x5d3d24, roughness: 0.84 });
  const cloth = new THREE.MeshStandardMaterial({ color: isPlayer ? 0xb89658 : 0x994a3d, roughness: 0.9 });
  const iron = new THREE.MeshStandardMaterial({ color: 0x3b4048, metalness: 0.6, roughness: 0.45 });
  const horseMat = new THREE.MeshStandardMaterial({ color: 0x73563c, roughness: 0.82 });

  // 车厢底座与弧顶油布篷
  const bed = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.45, 2.2), wood);
  bed.position.set(0, 0.65, -0.4);
  bed.castShadow = true;
  g.add(bed);

  const canopy = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.72, 2.05, 8, 1, false, 0, Math.PI), cloth);
  canopy.rotation.z = Math.PI / 2;
  canopy.rotation.y = Math.PI / 2;
  canopy.position.set(0, 0.88, -0.4);
  canopy.castShadow = true;
  g.add(canopy);

  // 左右大木轮（带铁箍）
  for (const sx of [-0.74, 0.74]) {
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.06, 6, 12), iron);
    wheel.rotation.y = Math.PI / 2;
    wheel.position.set(sx, 0.44, -0.4);
    g.add(wheel);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.14, 6), wood);
    hub.rotation.z = Math.PI / 2;
    hub.position.set(sx, 0.44, -0.4);
    g.add(hub);
  }

  // 双辕木与拉车骏马
  for (const sx of [-0.32, 0.32]) {
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 1.5), wood);
    shaft.position.set(sx, 0.65, 1.25);
    g.add(shaft);
  }
  const horseBody = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.68, 5, 8), horseMat);
  horseBody.rotation.x = Math.PI / 2;
  horseBody.position.set(0, 0.78, 1.45);
  horseBody.castShadow = true;
  g.add(horseBody);
  const horseNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 0.5, 6), horseMat);
  horseNeck.rotation.x = 0.52;
  horseNeck.position.set(0, 1.06, 1.88);
  g.add(horseNeck);

  return g;
}

/** 3A 自然风吹植被材质（Acerola 风格多频风浪 + 严冬自动树冠/草尖覆雪！） */
export function createWindSwayFoliageMaterial(
  uTime: { value: number },
  uWeatherWinter: { value: number },
  swayStrength = 0.18
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.86,
    metalness: 0.02,
  });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uTime;
    shader.uniforms.uWeatherWinter = uWeatherWinter;
    shader.uniforms.uSway = { value: swayStrength };
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         uniform float uTime;
         uniform float uSway;
         varying float vUpFactor;
         varying float vLocalY;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vUpFactor = clamp(objectNormal.y, 0.0, 1.0);
         vLocalY = transformed.y;
         vec4 instOrigin = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
         float bend = smoothstep(0.1, 2.2, transformed.y);
         // 双层风浪：宏观草原阵风波 + 局部高频叶颤
         float gust = sin(uTime * 1.65 + instOrigin.x * 0.075 + instOrigin.z * 0.055);
         float flutter = sin(uTime * 3.8 + instOrigin.x * 0.45 - instOrigin.z * 0.35) * 0.32;
         transformed.x += (gust + flutter) * uSway * bend;
         transformed.z += cos(uTime * 1.4 + instOrigin.z * 0.08) * uSway * 0.5 * bend;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         uniform float uWeatherWinter;
         varying float vUpFactor;
         varying float vLocalY;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
         // 在物理光照计算之前混入树冠顶面覆雪，保留完整明暗立体层次与深绿针叶/棕木对比！
         float tipGlow = smoothstep(0.15, 1.4, vLocalY);
         diffuseColor.rgb *= (0.90 + tipGlow * 0.16);
         float canopyMask = smoothstep(0.55, 1.35, vLocalY);
         float snowCap = smoothstep(0.32, 0.78, vUpFactor) * canopyMask * uWeatherWinter;
         diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92, 0.95, 0.98), snowCap * 0.78);`
      );
  };
  return mat;
}

/** 3A 环境资产 5：重型攻城投石车 */
export function buildTrebuchetMesh(): THREE.Group {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x6b472a, roughness: 0.8 });
  const iron = new THREE.MeshStandardMaterial({ color: 0x3b4048, metalness: 0.72, roughness: 0.36 });
  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.36, 2.8), wood);
  frame.position.y = 0.26;
  frame.castShadow = true;
  g.add(frame);

  for (const side of [-0.72, 0.72]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.1, 0.32), wood);
    pillar.position.set(side, 1.25, 0);
    pillar.castShadow = true;
    g.add(pillar);
    const brace = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.9, 0.18), wood);
    brace.position.set(side, 1.05, 0.72);
    brace.rotation.x = -0.58;
    g.add(brace);
  }

  const armPivot = new THREE.Group();
  armPivot.position.set(0, 2.15, 0);
  armPivot.name = 'armPivot';
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 3.6), wood);
  arm.position.z = -0.35;
  armPivot.add(arm);
  const counterweight = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.62, 0.62), iron);
  counterweight.position.set(0, -0.4, 1.18);
  armPivot.add(counterweight);
  g.add(armPivot);
  return g;
}

/** 3A 野外工程资产（对标《王于兴师》：前线烽火箭塔 / 拒马防线 / 军帐要塞） */
export function buildFieldStructureMesh(kind: 'watchtower' | 'barricade' | 'camp', faction: FactionId): THREE.Group {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x674528, roughness: 0.84 });
  const stone = new THREE.MeshStandardMaterial({ color: 0x7b7264, roughness: 0.9 });
  const roof = new THREE.MeshStandardMaterial({ color: 0x3b3532, roughness: 0.72 });
  const bannerMat = new THREE.MeshStandardMaterial({ color: FACTION_COLORS[faction].hex, roughness: 0.65 });
  const iron = new THREE.MeshStandardMaterial({ color: 0x3e444c, metalness: 0.68, roughness: 0.38 });

  if (kind === 'watchtower') {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.85, 2.2, 4), stone);
    base.rotation.y = Math.PI / 4;
    base.position.y = 1.1;
    base.castShadow = true;
    g.add(base);
    for (const [px, pz] of [[-0.85, -0.85], [0.85, -0.85], [-0.85, 0.85], [0.85, 0.85]]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 3.6, 6), wood);
      post.position.set(px, 3.8, pz);
      post.castShadow = true;
      g.add(post);
    }
    const deck = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.34, 2.6), wood);
    deck.position.y = 4.6;
    deck.castShadow = true;
    g.add(deck);
    const eave = new THREE.Mesh(new THREE.ConeGeometry(2.25, 1.35, 4), roof);
    eave.rotation.y = Math.PI / 4;
    eave.position.y = 6.2;
    eave.castShadow = true;
    g.add(eave);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.78, 6), new THREE.MeshBasicMaterial({ color: 0xff8c2b }));
    flame.position.set(0.95, 5.15, 0.95);
    g.add(flame);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 1.25), bannerMat);
    flag.position.set(-1.1, 5.5, 0);
    g.add(flag);
  } else if (kind === 'barricade') {
    // 三联秦汉铁箍拒马阵
    for (const ox of [-2.1, 0, 2.1]) {
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 1.9, 6), wood);
      beam.rotation.z = Math.PI / 2;
      beam.position.set(ox, 0.75, 0);
      beam.castShadow = true;
      g.add(beam);
      for (const ang of [-0.62, 0.62]) {
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.11, 2.2, 5), wood);
        spike.position.set(ox, 0.92, 0);
        spike.rotation.x = ang;
        spike.castShadow = true;
        g.add(spike);
      }
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.04, 5, 10), iron);
      band.rotation.y = Math.PI / 2;
      band.position.set(ox, 0.75, 0);
      g.add(band);
    }
  } else {
    // 前线军帐要塞（大帐 + 环绕木栅 + 军旗 + 粮堆）
    const tentMat = new THREE.MeshStandardMaterial({ color: 0xd8cdb4, roughness: 0.85 });
    const tentBase = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.6, 1.6, 8), tentMat);
    tentBase.position.y = 0.8;
    tentBase.castShadow = true;
    g.add(tentBase);
    const tentRoof = new THREE.Mesh(new THREE.ConeGeometry(2.75, 1.85, 8), bannerMat);
    tentRoof.position.y = 2.52;
    tentRoof.castShadow = true;
    g.add(tentRoof);
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6), new THREE.MeshStandardMaterial({ color: 0xf0c15a, metalness: 0.75, roughness: 0.25 }));
    finial.position.y = 3.55;
    g.add(finial);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      if (Math.abs(a - Math.PI * 0.5) < 0.45) continue;
      const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 1.65, 5), wood);
      stake.position.set(Math.cos(a) * 3.5, 0.82, Math.sin(a) * 3.5);
      g.add(stake);
    }
  }
  return g;
}

/** 3A 野外资源据点模型（对标《王于兴师》免铺路直占：粮村 / 林场 / 铁矿 / 石场） */
export function buildResourceNodeMesh(kind: 'grain' | 'wood' | 'iron' | 'stone', faction: FactionId | 'neutral'): THREE.Group {
  const g = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x6f6148, roughness: 0.92 });
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 4.3, 0.35, 10), baseMat);
  pad.position.y = 0.16;
  pad.receiveShadow = true;
  g.add(pad);

  if (kind === 'grain') {
    const siloMat = new THREE.MeshStandardMaterial({ color: 0xc8b282, roughness: 0.86 });
    const thatch = new THREE.MeshStandardMaterial({ color: 0xb38a3b, roughness: 0.88 });
    for (const [sx, sz, sc] of [[-1.2, -0.6, 1.0], [1.1, 0.4, 0.85]]) {
      const body = new THREE.Mesh(new THREE.CylinderGeometry(1.05 * sc, 1.15 * sc, 2.0 * sc, 10), siloMat);
      body.position.set(sx, 1.15 * sc, sz);
      body.castShadow = true;
      g.add(body);
      const top = new THREE.Mesh(new THREE.ConeGeometry(1.35 * sc, 1.1 * sc, 10), thatch);
      top.position.set(sx, 2.65 * sc, sz);
      top.castShadow = true;
      g.add(top);
    }
  } else if (kind === 'wood') {
    const logMat = new THREE.MeshStandardMaterial({ color: 0x6d4726, roughness: 0.88 });
    for (let row = 0; row < 3; row++) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 3.2, 7), logMat);
      log.rotation.z = Math.PI / 2;
      log.position.set(0, 0.55 + row * 0.45, -0.7 + row * 0.35);
      log.castShadow = true;
      g.add(log);
    }
    const shed = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.4, 1.6), new THREE.MeshStandardMaterial({ color: 0x7a5734, roughness: 0.85 }));
    shed.position.set(0.6, 0.95, 1.2);
    shed.castShadow = true;
    g.add(shed);
  } else if (kind === 'iron') {
    const oreMat = new THREE.MeshStandardMaterial({ color: 0x454d58, metalness: 0.58, roughness: 0.48 });
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(1.85, 0), oreMat);
    rock.position.set(-0.6, 1.35, -0.4);
    rock.scale.set(1.25, 0.95, 1.0);
    rock.castShadow = true;
    g.add(rock);
    const furnace = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.95, 2.2, 8), new THREE.MeshStandardMaterial({ color: 0x5c4a3e, roughness: 0.9 }));
    furnace.position.set(1.3, 1.25, 0.7);
    g.add(furnace);
    const glow = new THREE.Mesh(new THREE.SphereGeometry(0.32, 6, 6), new THREE.MeshBasicMaterial({ color: 0xff6e2b }));
    glow.position.set(1.3, 2.4, 0.7);
    g.add(glow);
  } else {
    const stMat = new THREE.MeshStandardMaterial({ color: 0x9b9588, roughness: 0.9 });
    for (const [bx, by, bz, s] of [[-1.0, 0.85, -0.5, 1.5], [1.1, 0.65, 0.6, 1.2], [0.2, 1.45, -0.3, 1.1]]) {
      const blk = new THREE.Mesh(new THREE.BoxGeometry(s, s * 0.78, s * 0.9), stMat);
      blk.position.set(bx, by, bz);
      blk.rotation.y = bx;
      blk.castShadow = true;
      g.add(blk);
    }
  }

  // 归属势力令旗（中立为素灰，我方占领即化为大秦玄金！）
  const flagHex = faction === 'neutral' ? 0x9fa6ab : FACTION_COLORS[faction].hex;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 4.6, 6), new THREE.MeshStandardMaterial({ color: 0x4b3621 }));
  pole.position.set(2.4, 2.4, -1.6);
  g.add(pole);
  const flag = new THREE.Mesh(
    new THREE.PlaneGeometry(1.4, 0.92),
    new THREE.MeshStandardMaterial({ color: flagHex, side: THREE.DoubleSide, roughness: 0.6 })
  );
  flag.name = 'ownerFlag';
  flag.position.set(3.05, 4.15, -1.6);
  g.add(flag);
  return g;
}
