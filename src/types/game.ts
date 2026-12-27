// ============================================================================
// 《兵法·兴师》核心领域模型与数据契约 (3A RTS + SLG Architecture)
// ============================================================================

export type FactionId = 'player' | 'wei' | 'chu' | 'zhao' | 'rebel';

export type WeatherType = 'clear' | 'fog' | 'rain' | 'winter';

export type TerrainBiome =
  | 'water'      // 大江/深水（严冬结冰可渡）
  | 'ford'       // 渡口/浅滩（涉水减速 + 受击+30%）
  | 'basin'      // 盆地/沃土（宜耕产粮，易被合围）
  | 'plain'      // 平原（标准行军）
  | 'forest'     // 密林（步弓隐匿伏击，骑兵减速且冲锋失效）
  | 'plateau'    // 高原/山脊（视野扩大，高打低+20%，上坡耗粮加倍）
  | 'mountain'   // 险峰峭壁（不可通行或极高通行代价）
  | 'pass';      // 险要关隘（一夫当关，高防御加成）

export type UnitClass = 'shield' | 'spear' | 'archer' | 'cavalry' | 'scout';

export type FormationType = 'wedge' | 'circle' | 'goose' | 'skirmish';

export type StrategistSkillId =
  | 'fire_attack'   // 火攻（暴雨失效）
  | 'ambush_surge'  // 密林奇袭
  | 'decoy_banner'  // 疑兵增灶
  | 'war_drums'     // 擂鼓振气
  | 'cut_supply';   // 劫营断粮

export type VirtueAlignment = 'righteous' | 'hegemon' | 'cunning';

export type LoyaltyState = 'sworn' | 'obedient' | 'biding_rebel';

export type SiegeStage = 'none' | 'breach' | 'street' | 'citadel';

export type ZoomTier = 'tactical' | 'campaign' | 'strategic';

export interface Resources {
  grain: number;
  wood: number;
  iron: number;
  stone: number;
}

export interface ResourceRates {
  grain: number;
  wood: number;
  iron: number;
  stone: number;
}

export interface ModularAppearance {
  headgear: 'topknot' | 'infantry_cap' | 'general_crest' | 'iron_helm' | 'scout_cowl';
  chestArmor: 'lamellar' | 'tunic' | 'bronze_plate';
  shoulderPads: 'none' | 'terracotta' | 'bronze_beast';
  weapon: 'halberd' | 'spear' | 'sword_shield' | 'crossbow' | 'lance' | 'scout_blade';
  cloak: 'none' | 'crimson' | 'obsidian' | 'jade';
  primaryTint: number;
  wearSeed: number;
}

export interface General {
  id: string;
  name: string;
  title: string;
  surname: string; // 绘于将旗的单字姓氏
  rarity: 'SSR' | 'SR' | 'R';
  commandCap: number; // 统御兵力上限 (>= 150 ~ 600)
  might: number;      // 武略 1-100
  intellect: number;  // 智谋 1-100
  virtue: VirtueAlignment;
  aptitude: Record<UnitClass, 'S' | 'A' | 'B'>;
  preferredClass: UnitClass;
  strategistSkill: StrategistSkillId;
  strategistSkillName: string;
  strategistDesc: string;
  faction: FactionId;
  owned: boolean;
  capturedFrom?: FactionId; // 战败收编来源
  baseAffinity: number;     // 基础相性 (20-85)
  rewardBonus: number;      // 赏赐优待累加
  humiliation: number;      // 战败屈辱度 (0-55)
  devotion: number;         // 归心值 0-100
  loyaltyState: LoyaltyState;
  appearance: ModularAppearance;
  deployedLegionId?: string;
}

export interface TacticalModifierSnapshot {
  counterBonus: number;    // K_兵种克制
  elevationBonus: number;  // K_地形高差
  flankBonus: number;      // K_侧翼/背击/伏击
  moraleMult: number;      // M_士气
  weatherNote: string;
  tags: string[];
}

export interface Legion {
  id: string;
  name: string;
  faction: FactionId;
  commanderId: string;
  strategistId?: string;
  unitClass: UnitClass;
  formation: FormationType;
  soldiers: number;       // 当前人数 (出征 >= 100，斥候编队例外可为精锐小队或百人斥候营)
  maxSoldiers: number;
  x: number;              // 世界坐标 X (-WORLD_HALF .. +WORLD_HALF)
  z: number;              // 世界坐标 Z
  vx: number;
  vz: number;
  facing: number;         // 朝向弧度
  targetX: number | null;
  targetZ: number | null;
  targetCityId?: string;
  targetLegionId?: string;
  morale: number;         // 0-100
  grain: number;          // 随军携带粮草
  maxGrain: number;
  stamina: number;        // 0-100
  stealth: boolean;       // 密林隐匿态
  revealedByScoutTimer: number; // 被斥候识破的剩余秒数
  ambushReady: boolean;   // 密林首击伏击就绪
  state: 'idle' | 'marching' | 'combat' | 'sieging' | 'routing' | 'surrendered';
  isDecoy?: boolean;      // 疑兵/增灶伪造部队
  decoyTimer?: number;
  skillCooldown: number;
  attackCooldown: number;
  siegeEngine?: 'ladder' | 'ram' | 'trebuchet';
  lastAttackedAt: number;
  hitFlash: number;
  visionLi: number;       // 视野半径（单位：里）
  rage?: number;          // 《王于兴师》风格战场怒气槽 0-100（满怒释放/强化军师技与破阵一击）
}

export type FieldStructureKind = 'watchtower' | 'barricade' | 'camp';

export interface FieldStructure {
  id: string;
  kind: FieldStructureKind;
  name: string;
  faction: FactionId;
  x: number;
  z: number;
  hp: number;
  maxHp: number;
  attackCooldown: number;
}

export interface ResourceNode {
  id: string;
  name: string;
  kind: 'grain' | 'wood' | 'iron' | 'stone';
  faction: FactionId | 'neutral';
  x: number;
  z: number;
  level: number;          // 1-3 开发等级（占领即产，可就地开发增产）
  hourlyYield: number;
}

export interface City {
  id: string;
  name: string;
  faction: FactionId;
  x: number;
  z: number;
  isCapital: boolean;
  wallLevel: number;      // 1-2纯石, 3-5包铁城防(需石+铁)
  wallHp: number;
  maxWallHp: number;
  citadelHp: number;
  maxCitadelHp: number;
  garrison: number;
  maxGarrison: number;
  garrisonMorale: number;
  siegeStage: SiegeStage;
  hasSecretTunnel: boolean;
  tunnelCooldown: number;
  stockpile: Resources;   // 城内可掠夺资源池
  protectedFloor: number; // 基础仓库保护量
  truceRemainingSec: number;   // 休战协议倒计时
  shieldRemainingSec: number;  // 破约强攻战后绝对保护盾
  scoutedTimer: number;        // 斥候窥探虚实剩余时间
  commanderId?: string;
  lastSiegeWasTruceBreak?: boolean;
}

export interface TradeCaravan {
  id: string;
  faction: FactionId;
  fromCityId: string;
  toCityId: string;
  x: number;
  z: number;
  progress: number; // 0..1
  direction: 1 | -1;
  cargo: Resources;
  hp: number;
  alive: boolean;
}

export interface Landmark {
  id: string;
  name: string;
  kind: 'pass' | 'ford' | 'plateau' | 'forest' | 'basin';
  x: number;
  z: number;
  radius: number;
  description: string;
}

export interface TechNode {
  id: string;
  branch: 'military' | 'infra' | 'trade' | 'intel';
  branchName: string;
  name: string;
  level: number;
  maxLevel: number;
  cost: Resources;
  effectDesc: string;
  unlocked: boolean;
}

export interface BuildingState {
  id: string;
  name: string;
  category: 'defense' | 'economy' | 'military';
  level: number;
  maxLevel: number;
  desc: string;
  tierNote: string;
  cost: Resources;
}

export interface BattleReport {
  id: string;
  timestamp: string;
  title: string;
  attackerName: string;
  defenderName: string;
  outcome: 'victory' | 'defeat' | 'surrender' | 'ambush' | 'truce_break' | 'rebellion';
  attackerLosses: number;
  defenderLosses: number;
  formulaBreakdown: {
    baseAttack: number;
    kCounter: number;
    kElevation: number;
    kFlankAmbush: number;
    mMorale: number;
    finalMultiplier: number;
    tags: string[];
  };
  loot?: Resources;
  lootPercent?: number;
  prestigeDelta: number;
  summary: string;
}

export interface PendingDecision {
  id: string;
  kind: 'surrender_choice' | 'feign_surrender_result' | 'rebellion_alert' | 'truce_break_confirm';
  title: string;
  subtitle: string;
  detail: string;
  targetCityId?: string;
  targetLegionId?: string;
  generalId?: string;
  options: Array<{
    id: string;
    label: string;
    sublabel: string;
    tone: 'virtue' | 'neutral' | 'ruthless';
  }>;
}

export interface GameConfig {
  worldSize: number;      // 240 单位 (1 单位 ≈ 0.5 里)
  gridRes: number;        // 128 x 128 高度场与流场网格
  fogRes: number;         // 128 x 128 三层迷雾纹理
}

export const GAME_CONFIG: GameConfig = {
  worldSize: 240,
  gridRes: 128,
  fogRes: 128,
};
