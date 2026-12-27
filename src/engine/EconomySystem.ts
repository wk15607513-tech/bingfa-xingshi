// ============================================================================
// 资源阶梯（粮/木/铁/石）、经济研究院四线科技树、即建城防与商队贸易系统
// 严格遵循：粮草为全局底层燃料（驻扎1.0x/行军1.5x/山地泥泞1.8x/激战2.5x）；
//           初级城墙仅耗石，高级包铁城防必须石+铁；前期器械耗木，重甲/包铁耗铁。
// ============================================================================

import { BuildingState, City, Legion, ResourceRates, Resources, TechNode, WeatherType } from '../types/game';
import { TerrainSystem } from './TerrainGenerator';

export class EconomySystem {
  public resources: Resources = {
    grain: 4200,
    wood: 1850,
    iron: 680,
    stone: 1600,
  };

  public hourlyRates: ResourceRates = {
    grain: 0,
    wood: 0,
    iron: 0,
    stone: 0,
  };

  /** 总部队编制份额（斥候严格占据此份额，允许一键 100% 全训斥候！） */
  public totalTroopQuota = 1200;
  public scoutQuotaPercent = 20; // 0..100%，可拉满至 100%

  public techs: TechNode[] = [];
  public buildings: BuildingState[] = [];

  constructor() {
    this.reset();
  }

  public reset(): void {
    this.resources = {
      grain: 4200,
      wood: 1850,
      iron: 680,
      stone: 1600,
    };
    this.totalTroopQuota = 1200;
    this.scoutQuotaPercent = 20;

    this.techs = [
      // 1. 军事阵法
      {
        id: 'tech_mil_formation',
        branch: 'military',
        branchName: '军事阵法',
        name: '八阵精研',
        level: 0,
        maxLevel: 3,
        cost: { grain: 350, wood: 260, iron: 120, stone: 0 },
        effectDesc: '锋矢/方圆/雁行/散兵阵形特效额外 +10%/级',
        unlocked: false,
      },
      {
        id: 'tech_mil_siege',
        branch: 'military',
        branchName: '军事阵法',
        name: '重型投石车',
        level: 0,
        maxLevel: 3,
        cost: { grain: 300, wood: 420, iron: 160, stone: 120 },
        effectDesc: '破墙阶段攻城器械伤害 +25%/级（木+铁阶梯耗材）',
        unlocked: false,
      },
      {
        id: 'tech_mil_scout',
        branch: 'military',
        branchName: '军事阵法',
        name: '斥候千里眼',
        level: 0,
        maxLevel: 3,
        cost: { grain: 280, wood: 180, iron: 60, stone: 0 },
        effectDesc: '斥候视野半径 +4.5 里/级，密林破隐距离显著提升',
        unlocked: false,
      },
      // 2. 农工基建
      {
        id: 'tech_inf_farm',
        branch: 'infra',
        branchName: '农工基建',
        name: '郑国渠水利',
        level: 0,
        maxLevel: 3,
        cost: { grain: 200, wood: 260, iron: 0, stone: 320 },
        effectDesc: '全境粮草产出 +22%/级，盆地沃土增益倍增',
        unlocked: false,
      },
      {
        id: 'tech_inf_ironwall',
        branch: 'infra',
        branchName: '农工基建',
        name: '包铁城防',
        level: 0,
        maxLevel: 3,
        cost: { grain: 240, wood: 120, iron: 260, stone: 340 },
        effectDesc: '解锁 Lv.3+ 包铁城墙，城防耐久 +30%/级',
        unlocked: false,
      },
      {
        id: 'tech_inf_road',
        branch: 'infra',
        branchName: '农工基建',
        name: '秦直驰道',
        level: 0,
        maxLevel: 3,
        cost: { grain: 260, wood: 180, iron: 0, stone: 360 },
        effectDesc: '全军行军速度 +12%/级，降低行军粮耗',
        unlocked: false,
      },
      // 3. 商贸外交
      {
        id: 'tech_trd_caravan',
        branch: 'trade',
        branchName: '商贸外交',
        name: '关市商队',
        level: 0,
        maxLevel: 3,
        cost: { grain: 220, wood: 300, iron: 40, stone: 0 },
        effectDesc: '商队单趟贸易收益 +35%/级，商队护甲提升',
        unlocked: false,
      },
      {
        id: 'tech_trd_ritual',
        branch: 'trade',
        branchName: '商贸外交',
        name: '礼乐教化',
        level: 0,
        maxLevel: 3,
        cost: { grain: 300, wood: 200, iron: 80, stone: 120 },
        effectDesc: '德望获取 +30%/级，战败收编将领归心值额外 +6/级',
        unlocked: false,
      },
      // 4. 情报诡道
      {
        id: 'tech_int_tunnel',
        branch: 'intel',
        branchName: '情报诡道',
        name: '城内暗道',
        level: 0,
        maxLevel: 2,
        cost: { grain: 240, wood: 280, iron: 80, stone: 260 },
        effectDesc: '守城时解锁“城内暗道奇袭”，直接绕后摧毁敌方投石器械',
        unlocked: false,
      },
      {
        id: 'tech_int_deception',
        branch: 'intel',
        branchName: '情报诡道',
        name: '诈降疑兵术',
        level: 0,
        maxLevel: 3,
        cost: { grain: 260, wood: 160, iron: 100, stone: 0 },
        effectDesc: '诈降对抗成功率 +15%/级，疑兵增灶持续时间翻倍',
        unlocked: false,
      },
    ];

    this.buildings = [
      {
        id: 'bld_wall',
        name: '主城城防',
        category: 'defense',
        level: 1,
        maxLevel: 5,
        desc: '抵御敌军破墙攻城，提升主城瞭望视野与守城高差箭伤。',
        tierNote: 'Lv.1→2 仅耗石料；Lv.3 起升级【包铁城防】必须耗铁+石！',
        cost: { grain: 0, wood: 0, iron: 0, stone: 380 }, // Lv.1->2 严格纯石！
      },
      {
        id: 'bld_granary',
        name: '太仓粮囤',
        category: 'economy',
        level: 1,
        maxLevel: 5,
        desc: '大幅提升关中盆地粮草产量，并提高被掠夺时的仓库底线保护量。',
        tierNote: '耗木+石（保障全局行军作战底层燃料）',
        cost: { grain: 0, wood: 260, iron: 0, stone: 220 },
      },
      {
        id: 'bld_foundry',
        name: '铁官冶铸坊',
        category: 'economy',
        level: 1,
        maxLevel: 5,
        desc: '开采冶炼青铜与生铁，供给重甲精兵、高阶兵器与包铁城防。',
        tierNote: '耗木+石+粮，产出核心战略铁矿',
        cost: { grain: 200, wood: 240, iron: 0, stone: 280 },
      },
      {
        id: 'bld_barracks',
        name: '大营校场',
        category: 'military',
        level: 1,
        maxLevel: 5,
        desc: '扩充总部队编制份额（+300 兵额/级），可自由分配给主力或斥候。',
        tierNote: 'Lv.1-2 耗粮+木；Lv.3+ 重装扩编需耗铁',
        cost: { grain: 320, wood: 280, iron: 0, stone: 120 },
      },
      {
        id: 'bld_watchtower',
        name: '烽燧哨塔',
        category: 'defense',
        level: 1,
        maxLevel: 4,
        desc: '扩大主城实时亮区半径，预警敌军潜伏斥候与破约奇袭。',
        tierNote: '前期纯耗木+石建造木构烽燧',
        cost: { grain: 120, wood: 320, iron: 0, stone: 160 },
      },
    ];
  }

  public getTechLevel(id: string): number {
    return this.techs.find((t) => t.id === id)?.level ?? 0;
  }

  public getBuildingLevel(id: string): number {
    return this.buildings.find((b) => b.id === id)?.level ?? 1;
  }

  public canAfford(cost: Resources): boolean {
    return (
      this.resources.grain >= cost.grain &&
      this.resources.wood >= cost.wood &&
      this.resources.iron >= cost.iron &&
      this.resources.stone >= cost.stone
    );
  }

  public spend(cost: Resources): boolean {
    if (!this.canAfford(cost)) return false;
    this.resources.grain -= cost.grain;
    this.resources.wood -= cost.wood;
    this.resources.iron -= cost.iron;
    this.resources.stone -= cost.stone;
    return true;
  }

  public addResources(delta: Partial<Resources>): void {
    this.resources.grain = Math.max(0, this.resources.grain + (delta.grain ?? 0));
    this.resources.wood = Math.max(0, this.resources.wood + (delta.wood ?? 0));
    this.resources.iron = Math.max(0, this.resources.iron + (delta.iron ?? 0));
    this.resources.stone = Math.max(0, this.resources.stone + (delta.stone ?? 0));
  }

  /** 研究院瞬时点亮科技（《王于兴师》减肝体验） */
  public upgradeTech(id: string): { ok: boolean; msg: string } {
    const t = this.techs.find((x) => x.id === id);
    if (!t) return { ok: false, msg: '未找到科技节点' };
    if (t.level >= t.maxLevel) return { ok: false, msg: `${t.name} 已达满级` };
    if (!this.spend(t.cost)) return { ok: false, msg: '资源不足，无法研习此项科技' };

    t.level++;
    t.unlocked = true;
    t.cost = {
      grain: Math.round(t.cost.grain * 1.45),
      wood: Math.round(t.cost.wood * 1.45),
      iron: Math.round(t.cost.iron * 1.5),
      stone: Math.round(t.cost.stone * 1.45),
    };
    return { ok: true, msg: `研究院突破：【${t.name}】升至 Lv.${t.level}` };
  }

  /** 即时城防/内政升级（严格执行城墙 石→石+铁 阶梯消耗） */
  public upgradeBuilding(id: string, playerCapital?: City): { ok: boolean; msg: string } {
    const b = this.buildings.find((x) => x.id === id);
    if (!b) return { ok: false, msg: '未找到建筑' };
    if (b.level >= b.maxLevel) return { ok: false, msg: `${b.name} 已达最高等级` };

    if (!this.spend(b.cost)) {
      return { ok: false, msg: `资源不足！升级 ${b.name} 需要 粮${b.cost.grain} 木${b.cost.wood} 铁${b.cost.iron} 石${b.cost.stone}` };
    }

    b.level++;

    if (b.id === 'bld_wall' && playerCapital) {
      playerCapital.wallLevel = b.level;
      const ironTechBonus = 1 + this.getTechLevel('tech_inf_ironwall') * 0.3;
      playerCapital.maxWallHp = Math.round((900 + b.level * 480) * ironTechBonus);
      playerCapital.wallHp = playerCapital.maxWallHp;
      // 阶梯消耗规则：下一级 >= 3 时强制加入【铁】作为包铁城防耗材！
      const nextLv = b.level + 1;
      b.cost = {
        grain: Math.round(180 * nextLv),
        wood: nextLv >= 3 ? 160 * (nextLv - 1) : 0,
        iron: nextLv >= 3 ? 240 * (nextLv - 2) : 0,
        stone: Math.round(380 * nextLv * 1.15),
      };
    } else if (b.id === 'bld_barracks') {
      this.totalTroopQuota += 300;
      const nextLv = b.level + 1;
      b.cost = {
        grain: Math.round(320 * nextLv),
        wood: Math.round(280 * nextLv),
        iron: nextLv >= 3 ? 180 * (nextLv - 2) : 0,
        stone: Math.round(140 * nextLv),
      };
    } else {
      b.cost = {
        grain: Math.round(b.cost.grain * 1.45),
        wood: Math.round(b.cost.wood * 1.45),
        iron: Math.round((b.cost.iron || (b.level >= 3 ? 90 : 0)) * 1.45),
        stone: Math.round(b.cost.stone * 1.45),
      };
    }

    const ironNotice = b.id === 'bld_wall' && b.level >= 3 ? '（已启用【包铁城防】加固！）' : '';
    return { ok: true, msg: `【${b.name}】即刻竣工至 Lv.${b.level}${ironNotice}` };
  }

  /** 计算每小时产耗并按实时 dt 更新国库与军队随军余粮 */
  public tick(
    dt: number,
    legions: Legion[],
    cities: City[],
    terrain: TerrainSystem,
    weather: WeatherType,
    prestige: number
  ): { starvingLegions: string[] } {
    const farmTech = 1 + this.getTechLevel('tech_inf_farm') * 0.22;
    const granaryLv = this.getBuildingLevel('bld_granary');
    const foundryLv = this.getBuildingLevel('bld_foundry');
    const roadReduction = Math.max(0.7, 1 - this.getTechLevel('tech_inf_road') * 0.08);
    // 德望正向提升民心产出，恶名降低产出
    const prestigeOrderMult = 1 + Math.max(-0.22, Math.min(0.25, prestige * 0.003));

    const ownedCities = cities.filter((c) => c.faction === 'player');
    const cityFactor = Math.max(1, ownedCities.length);

    // 基础每小时产出
    const grossGrainPerHr = (780 + granaryLv * 240) * farmTech * cityFactor * prestigeOrderMult;
    const woodPerHr = (420 + granaryLv * 70) * cityFactor * prestigeOrderMult;
    const ironPerHr = (180 + foundryLv * 115) * cityFactor * prestigeOrderMult;
    const stonePerHr = (380 + foundryLv * 65) * cityFactor * prestigeOrderMult;

    // 计算所有己方部队的实时粮草消耗（严格按系数：驻扎1.0 / 行军1.5 / 山地泥泞1.8 / 激战2.5）
    let grainDrainPerHr = 0;
    const starvingLegions: string[] = [];

    for (const legion of legions) {
      if (legion.faction !== 'player' || legion.soldiers <= 0 || legion.isDecoy) continue;
      const biome = terrain.getBiomeAt(legion.x, legion.z);
      let coeff = 1.0; // 驻扎 1.0x
      if (legion.state === 'combat' || legion.state === 'sieging') {
        coeff = 2.5; // 激战 2.5x
      } else if (legion.state === 'marching') {
        coeff = biome === 'plateau' || weather === 'rain' ? 1.8 : 1.5; // 山地/泥泞 1.8x, 普通行军 1.5x
      }
      // 单位粮耗（每百人每小时基础 42 粮）
      const legionHourlyDrain = (legion.soldiers / 100) * 42 * coeff * roadReduction;
      grainDrainPerHr += legionHourlyDrain;

      // 随军粮草扣除（1 现实秒 ≈ 游戏内 1.2 分钟以便玩家直观感受粮草流动）
      const simHours = dt * (1 / 48);
      const stepDrain = legionHourlyDrain * simHours;

      // 若部队处于己方城池补给圈内（56步内），自动从国库持续补给粮草，杜绝家门口待命饿死！
      const nearHome = ownedCities.some((c) => Math.hypot(c.x - legion.x, c.z - legion.z) < 56);
      if (nearHome && this.resources.grain > stepDrain) {
        legion.grain = Math.min(legion.maxGrain, legion.grain + dt * 16);
      } else {
        const idleDiscount = legion.state === 'idle' ? 0.45 : 1.0;
        legion.grain = Math.max(0, legion.grain - stepDrain * 1.15 * idleDiscount);
      }

      // 断粮后果：士气崩盘 + 逃兵！
      if (legion.grain <= 1) {
        legion.morale = Math.max(0, legion.morale - dt * 5.2);
        if (Math.random() < dt * 1.6 && legion.soldiers > 10) {
          legion.soldiers = Math.max(0, legion.soldiers - Math.ceil(legion.soldiers * 0.03));
        }
        starvingLegions.push(legion.name);
      }
    }

    this.hourlyRates = {
      grain: Math.round(grossGrainPerHr - grainDrainPerHr),
      wood: Math.round(woodPerHr),
      iron: Math.round(ironPerHr),
      stone: Math.round(stonePerHr),
    };

    const simHours = dt * (1 / 48);
    this.resources.grain = Math.max(0, this.resources.grain + this.hourlyRates.grain * simHours);
    this.resources.wood += this.hourlyRates.wood * simHours;
    this.resources.iron += this.hourlyRates.iron * simHours;
    this.resources.stone += this.hourlyRates.stone * simHours;

    return { starvingLegions };
  }

  /** 获取当前总编制中：斥候编制与主力编制人数 */
  public getQuotaSplit(legions: Legion[]): {
    totalQuota: number;
    scoutQuota: number;
    mainQuota: number;
    deployedTotal: number;
    deployedScouts: number;
    deployedMain: number;
    remainingTotal: number;
  } {
    const scoutQuota = Math.round((this.totalTroopQuota * this.scoutQuotaPercent) / 100);
    const mainQuota = this.totalTroopQuota - scoutQuota;
    let deployedScouts = 0;
    let deployedMain = 0;
    for (const l of legions) {
      if (l.faction !== 'player' || l.isDecoy || l.soldiers <= 0) continue;
      if (l.unitClass === 'scout') deployedScouts += l.soldiers;
      else deployedMain += l.soldiers;
    }
    const deployedTotal = deployedScouts + deployedMain;
    return {
      totalQuota: this.totalTroopQuota,
      scoutQuota,
      mainQuota,
      deployedTotal,
      deployedScouts,
      deployedMain,
      remainingTotal: Math.max(0, this.totalTroopQuota - deployedTotal),
    };
  }
}
