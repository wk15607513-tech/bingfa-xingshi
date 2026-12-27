// ============================================================================
// 核心战斗、阵形、攻城三阶段、掠夺(60% vs 20%破约)与诈降对抗结算引擎
// 严格遵循公式：
// 实际伤害 = 基础攻击 × (1 + K_兵种克制) × (1 + K_地形高差) × (1 + K_侧翼/背击/伏击) × M_士气
// ============================================================================

import {
  BattleReport,
  City,
  FormationType,
  General,
  Legion,
  Resources,
  TacticalModifierSnapshot,
  TerrainBiome,
  UnitClass,
  WeatherType,
} from '../types/game';
import { TerrainSystem } from './TerrainGenerator';

export const UNIT_CLASS_META: Record<
  UnitClass,
  {
    name: string;
    short: string;
    baseAtk: number;
    baseDef: number;
    speed: number;
    range: number;
    visionLi: number;
    ironCostPer100: number;
    woodCostPer100: number;
    grainCostPer100: number;
  }
> = {
  shield: {
    name: '玄甲盾兵',
    short: '盾',
    baseAtk: 13.5,
    baseDef: 1.28,
    speed: 5.4,
    range: 4.5,
    visionLi: 11,
    ironCostPer100: 55,
    woodCostPer100: 35,
    grainCostPer100: 120,
  },
  spear: {
    name: '秦戈长矛',
    short: '矛',
    baseAtk: 16.0,
    baseDef: 1.05,
    speed: 5.8,
    range: 5.2,
    visionLi: 11,
    ironCostPer100: 45,
    woodCostPer100: 45,
    grainCostPer100: 115,
  },
  archer: {
    name: '大秦强弩',
    short: '弩',
    baseAtk: 17.5,
    baseDef: 0.78,
    speed: 5.6,
    range: 15.5,
    visionLi: 13,
    ironCostPer100: 30,
    woodCostPer100: 75,
    grainCostPer100: 110,
  },
  cavalry: {
    name: '虎贲铁骑',
    short: '骑',
    baseAtk: 20.5,
    baseDef: 1.0,
    speed: 9.2,
    range: 5.0,
    visionLi: 14,
    ironCostPer100: 85,
    woodCostPer100: 40,
    grainCostPer100: 165,
  },
  scout: {
    name: '锐士斥候',
    short: '斥',
    baseAtk: 11.2,
    baseDef: 0.82,
    speed: 11.4,
    range: 6.0,
    visionLi: 22,
    ironCostPer100: 15,
    woodCostPer100: 30,
    grainCostPer100: 85,
  },
};

export const FORMATION_META: Record<
  FormationType,
  {
    name: string;
    desc: string;
    atkMult: number;
    defMult: number;
    speedMult: number;
    rangeMult: number;
    antiCavBonus: number;
    forestBonus: number;
  }
> = {
  wedge: {
    name: '锋矢阵',
    desc: '破阵冲锋：攻击+18%，移速+10%，侧背冲击更猛，防御-10%',
    atkMult: 1.18,
    defMult: 0.9,
    speedMult: 1.1,
    rangeMult: 1.0,
    antiCavBonus: 0,
    forestBonus: 0,
  },
  circle: {
    name: '方圆阵',
    desc: '抗骑坚守：防御+25%，克制骑兵+22%，移速-16%',
    atkMult: 0.94,
    defMult: 1.25,
    speedMult: 0.84,
    rangeMult: 1.0,
    antiCavBonus: 0.22,
    forestBonus: 0,
  },
  goose: {
    name: '雁行阵',
    desc: '弓弩齐射：远程射程+20%，弩箭伤害+16%，近防-12%',
    atkMult: 1.16,
    defMult: 0.88,
    speedMult: 0.95,
    rangeMult: 1.2,
    antiCavBonus: 0,
    forestBonus: 0,
  },
  skirmish: {
    name: '鸳鸯散兵阵',
    desc: '林地/山地作战：免疫密林/山地减速惩罚，伏击与山地攻防+14%',
    atkMult: 1.06,
    defMult: 1.08,
    speedMult: 1.05,
    rangeMult: 1.0,
    antiCavBonus: 0.06,
    forestBonus: 0.14,
  },
};

/** 计算兵种克制系数 K_兵种克制 */
export function getCounterBonus(attacker: UnitClass, defender: UnitClass, defenderFormation: FormationType): number {
  let k = 0;
  if (attacker === 'spear' && defender === 'cavalry') k = 0.3;
  else if (attacker === 'cavalry' && defender === 'archer') k = 0.32;
  else if (attacker === 'archer' && defender === 'spear') k = 0.22;
  else if (attacker === 'shield' && defender === 'archer') k = 0.18;
  else if (attacker === 'archer' && defender === 'shield') k = -0.22;
  else if (attacker === 'cavalry' && defender === 'spear') k = -0.24;
  else if (attacker === 'scout' && defender === 'scout') k = 0.25;

  if (attacker === 'cavalry' && defenderFormation === 'circle') {
    k -= 0.22;
  }
  return k;
}

/** 计算地形高差、涉水、密林、侧翼/背击/伏击综合修正 */
export function evaluateTacticalModifiers(
  attacker: Legion,
  defender: Legion,
  terrain: TerrainSystem,
  weather: WeatherType,
  formationTechLv: number,
  attackerGen?: General
): TacticalModifierSnapshot {
  const tags: string[] = [];
  const kCounter = getCounterBonus(attacker.unitClass, defender.unitClass, defender.formation);
  if (kCounter > 0.1) tags.push(`兵种克制 +${Math.round(kCounter * 100)}%`);
  if (kCounter < -0.1) tags.push(`遭阵克制 ${Math.round(kCounter * 100)}%`);

  const hAtk = terrain.getHeightAt(attacker.x, attacker.z);
  const hDef = terrain.getHeightAt(defender.x, defender.z);
  const dh = hAtk - hDef;
  const atkBiome = terrain.getBiomeAt(attacker.x, attacker.z);
  const defBiome = terrain.getBiomeAt(defender.x, defender.z);

  let kElevation = 0;
  if (dh > 1.8 || atkBiome === 'plateau') {
    kElevation = Math.min(0.25, 0.15 + Math.max(0, dh - 1.8) * 0.025);
    tags.push(`高地压制 +${Math.round(kElevation * 100)}%`);
  } else if (dh < -2.2) {
    kElevation = -0.14;
    tags.push('仰攻受阻 -14%');
  }

  if ((defBiome === 'ford' || defBiome === 'water') && weather !== 'winter') {
    kElevation += 0.3;
    tags.push('敌军涉水 +30%');
  }

  if (defBiome === 'pass') {
    kElevation -= 0.22;
    tags.push('关隘险守 -22%');
  }

  if (attacker.unitClass === 'cavalry' && atkBiome === 'forest') {
    kElevation -= 0.28;
    tags.push('骑兵入林失效 -28%');
  }

  let kFlank = 0;
  const angleFromDefToAtk = Math.atan2(attacker.x - defender.x, attacker.z - defender.z);
  let angleDiff = Math.abs(angleFromDefToAtk - defender.facing) % (Math.PI * 2);
  if (angleDiff > Math.PI) angleDiff = Math.PI * 2 - angleDiff;

  if (attacker.ambushReady && (atkBiome === 'forest' || attacker.stealth)) {
    kFlank = 0.5;
    tags.push('密林首击伏击 +50% · 震慑士气-20%');
  } else if (angleDiff > (Math.PI * 3) / 4) {
    kFlank = 0.4;
    tags.push('背击突袭 +40%');
  } else if (angleDiff > Math.PI / 3) {
    kFlank = 0.25;
    tags.push('侧翼包抄 +25%');
  }

  const form = FORMATION_META[attacker.formation];
  const techFormBonus = formationTechLv * 0.1;
  if (attacker.formation === 'skirmish' && (atkBiome === 'forest' || atkBiome === 'plateau')) {
    kElevation += form.forestBonus + techFormBonus * 0.5;
    tags.push('散兵林山精通');
  }

  const moraleMult = 0.55 + (Math.max(0, Math.min(100, attacker.morale)) / 100) * 0.65;
  if (attacker.morale >= 85) tags.push('士气高昂');
  else if (attacker.morale < 30) tags.push('士气动摇');

  if (attackerGen?.loyaltyState === 'sworn') {
    tags.push('死战效忠 +8%');
  }

  const weatherNote =
    weather === 'fog'
      ? '大雾压境'
      : weather === 'rain'
        ? '暴雨泥泞'
        : weather === 'winter'
          ? '严冬冰封'
          : '天清气朗';

  return {
    counterBonus: kCounter,
    elevationBonus: kElevation,
    flankBonus: kFlank,
    moraleMult,
    weatherNote,
    tags,
  };
}

/** 计算单次野战交锋伤亡与士气冲击 */
export function resolveFieldStrike(
  attacker: Legion,
  defender: Legion,
  terrain: TerrainSystem,
  weather: WeatherType,
  formationTechLv: number,
  attackerGen?: General,
  defenderGen?: General
): {
  casualties: number;
  moraleDamage: number;
  wasAmbush: boolean;
  mods: TacticalModifierSnapshot;
  baseAttack: number;
  finalMultiplier: number;
} {
  const mods = evaluateTacticalModifiers(attacker, defender, terrain, weather, formationTechLv, attackerGen);
  const atkMeta = UNIT_CLASS_META[attacker.unitClass];
  const defMeta = UNIT_CLASS_META[defender.unitClass];
  const atkForm = FORMATION_META[attacker.formation];
  const defForm = FORMATION_META[defender.formation];

  const mightFactor = attackerGen ? 0.85 + attackerGen.might / 160 : 1.0;
  const swornBonus = attackerGen?.loyaltyState === 'sworn' ? 1.08 : 1.0;
  const techMult = 1 + formationTechLv * 0.08;
  const troopScale = Math.sqrt(Math.max(25, attacker.soldiers) / 100);

  const baseAttack = atkMeta.baseAtk * atkForm.atkMult * mightFactor * swornBonus * techMult * troopScale;
  const finalMultiplier =
    Math.max(0.35, 1 + mods.counterBonus) *
    Math.max(0.45, 1 + mods.elevationBonus) *
    (1 + mods.flankBonus) *
    mods.moraleMult;

  const defRating = defMeta.baseDef * defForm.defMult * (defenderGen ? 0.9 + defenderGen.might / 280 : 1.0);
  const rawDamage = (baseAttack * finalMultiplier) / defRating;
  const casualties = Math.max(2, Math.round(rawDamage));

  const wasAmbush = mods.flankBonus >= 0.49;
  let moraleDamage = Math.min(18, (casualties / Math.max(40, defender.soldiers)) * 95);
  if (wasAmbush) {
    moraleDamage += 20;
    attacker.ambushReady = false;
    attacker.stealth = false;
  } else if (mods.flankBonus >= 0.39) {
    moraleDamage += 9;
  } else if (mods.flankBonus >= 0.24) {
    moraleDamage += 5;
  }

  return {
    casualties,
    moraleDamage,
    wasAmbush,
    mods,
    baseAttack: Math.round(baseAttack * 10) / 10,
    finalMultiplier: Math.round(finalMultiplier * 100) / 100,
  };
}

/** 计算攻城掠夺资源：常规最多 60%，休战期破约强攻最多 20%（保留仓库保护底线） */
export function calculateSiegeLoot(city: City, isTruceBreak: boolean): { loot: Resources; percent: number } {
  const maxPct = isTruceBreak ? 0.2 : 0.6;
  const floor = city.protectedFloor;
  const lootable = (val: number) => Math.max(0, Math.floor((val - floor) * maxPct));
  const loot: Resources = {
    grain: lootable(city.stockpile.grain),
    wood: lootable(city.stockpile.wood),
    iron: lootable(city.stockpile.iron),
    stone: lootable(city.stockpile.stone),
  };
  city.stockpile.grain -= loot.grain;
  city.stockpile.wood -= loot.wood;
  city.stockpile.iron -= loot.iron;
  city.stockpile.stone -= loot.stone;
  return { loot, percent: Math.round(maxPct * 100) };
}

/** 诈降对抗判定：双方主帅智谋 + 斥候渗透度动态对抗 */
export function resolveFeignSurrenderContest(
  attackerIntellect: number,
  scoutRatioPercent: number,
  deceptionTechLv: number,
  defenderIntellect: number,
  cityScouted: boolean
): { success: boolean; winChance: number; roll: number; detail: string } {
  const infiltration = scoutRatioPercent * 0.28 + (cityScouted ? 18 : 0) + deceptionTechLv * 15;
  const atkScore = attackerIntellect + infiltration;
  const defScore = defenderIntellect + 22;
  const winChance = Math.max(15, Math.min(90, Math.round(50 + (atkScore - defScore) * 0.85)));
  const roll = Math.floor(Math.random() * 100) + 1;
  const success = roll <= winChance;
  const detail = `我方智谋(${attackerIntellect}) + 斥候渗透(${Math.round(infiltration)}) vs 敌帅防备(${defScore}) → 胜算 ${winChance}%（掷点 ${roll}）`;
  return { success, winChance, roll, detail };
}

/** 预览某行军路径目标点的战术修正标签（用于中景拖拽箭头实时浮动提示） */
export function previewRouteTags(
  legion: Legion,
  targetX: number,
  targetZ: number,
  terrain: TerrainSystem,
  weather: WeatherType,
  nearbyEnemy?: Legion
): string[] {
  const tags: string[] = [];
  const targetBiome: TerrainBiome = terrain.getBiomeAt(targetX, targetZ);
  const startH = terrain.getHeightAt(legion.x, legion.z);
  const endH = terrain.getHeightAt(targetX, targetZ);

  if (targetBiome === 'plateau' || endH - startH > 2.2) {
    tags.push('抢占高地 · 视野+30% / 伤害+20% / 耗粮1.8x');
  }
  if (targetBiome === 'forest') {
    if (legion.unitClass === 'cavalry') tags.push('⚠ 骑兵入林减速且冲锋失效');
    else tags.push('入林隐匿 · 首击伏击+50%');
  }
  if (targetBiome === 'ford' || targetBiome === 'water') {
    if (weather === 'winter') tags.push('严冬冰封 · 踏冰奇袭无涉水罚');
    else tags.push('⚠ 涉水渡河 · 移速骤降 / 受击+30%');
  }
  if (targetBiome === 'pass') {
    tags.push('咽喉关隘 · 防御+22%');
  }
  if (nearbyEnemy) {
    const angle = Math.atan2(targetX - nearbyEnemy.x, targetZ - nearbyEnemy.z);
    let diff = Math.abs(angle - nearbyEnemy.facing) % (Math.PI * 2);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    if (diff > (Math.PI * 3) / 4) tags.push('背击突袭 +40%');
    else if (diff > Math.PI / 3) tags.push('侧翼包抄 +25%');
  }
  if (tags.length === 0) tags.push(`${terrain.getBiomeLabel(targetBiome)} · 正常行军 1.5x 粮耗`);
  return tags;
}

export function createBattleReport(partial: Omit<BattleReport, 'id' | 'timestamp'>): BattleReport {
  const now = new Date();
  const ts = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
  return {
    id: `rpt_${Date.now()}_${Math.floor(Math.random() * 999)}`,
    timestamp: ts,
    ...partial,
  };
}
