// ============================================================================
// 将领抽卡、军师位配置与“归心值 / 隐忍待叛”状态机
// 严格遵循：归心值 = 基础相性 + 主公声望修正 + 赏赐优待 - 战败屈辱度 - 主公恶名惩罚
// 低于 30 进入“隐忍待叛”态（表面顺从纳贡，关键战役阵前倒戈）
// ============================================================================

import { FactionId, General, LoyaltyState } from '../types/game';

export const INITIAL_GENERAL_POOL: Omit<General, 'devotion' | 'loyaltyState'>[] = [
  {
    id: 'gen_baiqi',
    name: '白起',
    title: '武安君',
    surname: '白',
    rarity: 'SSR',
    commandCap: 420,
    might: 99,
    intellect: 89,
    virtue: 'hegemon',
    aptitude: { shield: 'A', spear: 'S', archer: 'A', cavalry: 'S', scout: 'A' },
    preferredClass: 'spear',
    strategistSkill: 'ambush_surge',
    strategistSkillName: '伊阙奇袭',
    strategistDesc: '瞬间赋予所部伏击突袭加成，撕裂敌军侧翼并大幅震慑敌军士气。',
    faction: 'player',
    owned: true,
    baseAffinity: 76,
    rewardBonus: 8,
    humiliation: 0,
    appearance: {
      headgear: 'general_crest',
      chestArmor: 'bronze_plate',
      shoulderPads: 'bronze_beast',
      weapon: 'halberd',
      cloak: 'crimson',
      primaryTint: 0xc9963b,
      wearSeed: 11,
    },
  },
  {
    id: 'gen_mengtian',
    name: '蒙恬',
    title: '中华第一勇士',
    surname: '蒙',
    rarity: 'SSR',
    commandCap: 380,
    might: 93,
    intellect: 84,
    virtue: 'righteous',
    aptitude: { shield: 'S', spear: 'S', archer: 'A', cavalry: 'A', scout: 'B' },
    preferredClass: 'shield',
    strategistSkill: 'war_drums',
    strategistSkillName: '玄甲擂鼓',
    strategistDesc: '战鼓雷鸣，瞬间恢复 28 点士气并强化全军防御与抗骑能力。',
    faction: 'player',
    owned: true,
    baseAffinity: 82,
    rewardBonus: 6,
    humiliation: 0,
    appearance: {
      headgear: 'iron_helm',
      chestArmor: 'bronze_plate',
      shoulderPads: 'bronze_beast',
      weapon: 'sword_shield',
      cloak: 'obsidian',
      primaryTint: 0xc9963b,
      wearSeed: 22,
    },
  },
  {
    id: 'gen_chenping',
    name: '陈平',
    title: '六出奇计',
    surname: '陈',
    rarity: 'SSR',
    commandCap: 260,
    might: 52,
    intellect: 98,
    virtue: 'cunning',
    aptitude: { shield: 'B', spear: 'B', archer: 'A', cavalry: 'B', scout: 'S' },
    preferredClass: 'scout',
    strategistSkill: 'decoy_banner',
    strategistSkillName: '增灶疑兵',
    strategistDesc: '于迷雾边缘布置假军旗与灶火，迷惑敌军主帅并提升诈降/识破率。',
    faction: 'player',
    owned: true,
    baseAffinity: 66,
    rewardBonus: 4,
    humiliation: 0,
    appearance: {
      headgear: 'scout_cowl',
      chestArmor: 'tunic',
      shoulderPads: 'none',
      weapon: 'scout_blade',
      cloak: 'jade',
      primaryTint: 0x628c74,
      wearSeed: 33,
    },
  },
  {
    id: 'gen_zhanghan',
    name: '章邯',
    title: '少府名将',
    surname: '章',
    rarity: 'SR',
    commandCap: 320,
    might: 86,
    intellect: 81,
    virtue: 'hegemon',
    aptitude: { shield: 'A', spear: 'A', archer: 'S', cavalry: 'A', scout: 'A' },
    preferredClass: 'archer',
    strategistSkill: 'fire_attack',
    strategistSkillName: '火矢焚营',
    strategistDesc: '齐射火箭焚烧敌阵，造成高额范围杀伤与士气动摇（暴雨天失效！）。',
    faction: 'player',
    owned: true,
    baseAffinity: 48,
    rewardBonus: 0,
    humiliation: 24, // 初始演示：曾经战败收编，若主公恶名上升或未加赏赐易滑入“隐忍待叛”
    capturedFrom: 'wei',
    appearance: {
      headgear: 'infantry_cap',
      chestArmor: 'lamellar',
      shoulderPads: 'terracotta',
      weapon: 'crossbow',
      cloak: 'obsidian',
      primaryTint: 0xa67c37,
      wearSeed: 44,
    },
  },
  // ---- 抽卡池名将 ----
  {
    id: 'gen_hanxin',
    name: '韩信',
    title: '国士无双·兵仙',
    surname: '韩',
    rarity: 'SSR',
    commandCap: 500,
    might: 94,
    intellect: 99,
    virtue: 'hegemon',
    aptitude: { shield: 'S', spear: 'S', archer: 'S', cavalry: 'S', scout: 'S' },
    preferredClass: 'cavalry',
    strategistSkill: 'cut_supply',
    strategistSkillName: '明修暗度·断粮',
    strategistDesc: '奇兵绕后焚毁敌军随军粮草 45%，令敌阵不战自溃。',
    faction: 'player',
    owned: false,
    baseAffinity: 64,
    rewardBonus: 0,
    humiliation: 0,
    appearance: {
      headgear: 'general_crest',
      chestArmor: 'bronze_plate',
      shoulderPads: 'bronze_beast',
      weapon: 'lance',
      cloak: 'crimson',
      primaryTint: 0xdba948,
      wearSeed: 55,
    },
  },
  {
    id: 'gen_huoqubing',
    name: '霍去病',
    title: '冠军侯',
    surname: '霍',
    rarity: 'SSR',
    commandCap: 440,
    might: 98,
    intellect: 87,
    virtue: 'righteous',
    aptitude: { shield: 'A', spear: 'A', archer: 'A', cavalry: 'S', scout: 'S' },
    preferredClass: 'cavalry',
    strategistSkill: 'ambush_surge',
    strategistSkillName: '千里奔袭',
    strategistDesc: '轻骑疾突，对敌侧翼/背击发动毁灭性冲锋。',
    faction: 'player',
    owned: false,
    baseAffinity: 78,
    rewardBonus: 0,
    humiliation: 0,
    appearance: {
      headgear: 'general_crest',
      chestArmor: 'bronze_plate',
      shoulderPads: 'bronze_beast',
      weapon: 'lance',
      cloak: 'crimson',
      primaryTint: 0xd9a13b,
      wearSeed: 66,
    },
  },
  {
    id: 'gen_zhangliang',
    name: '张良',
    title: '谋圣·留侯',
    surname: '张',
    rarity: 'SSR',
    commandCap: 280,
    might: 48,
    intellect: 100,
    virtue: 'righteous',
    aptitude: { shield: 'B', spear: 'B', archer: 'S', cavalry: 'B', scout: 'S' },
    preferredClass: 'archer',
    strategistSkill: 'fire_attack',
    strategistSkillName: '运筹烈焰',
    strategistDesc: '借风施火攻，大范围焚烧敌军并压制士气（暴雨天失效）。',
    faction: 'player',
    owned: false,
    baseAffinity: 74,
    rewardBonus: 0,
    humiliation: 0,
    appearance: {
      headgear: 'topknot',
      chestArmor: 'tunic',
      shoulderPads: 'none',
      weapon: 'crossbow',
      cloak: 'jade',
      primaryTint: 0x6ea68b,
      wearSeed: 77,
    },
  },
  {
    id: 'gen_wangjian',
    name: '王翦',
    title: '老成持重',
    surname: '王',
    rarity: 'SSR',
    commandCap: 480,
    might: 91,
    intellect: 93,
    virtue: 'righteous',
    aptitude: { shield: 'S', spear: 'S', archer: 'A', cavalry: 'A', scout: 'A' },
    preferredClass: 'shield',
    strategistSkill: 'war_drums',
    strategistSkillName: '坚壁清野',
    strategistDesc: '稳固全军阵线，回复士气并降低所受攻城/野战伤害。',
    faction: 'player',
    owned: false,
    baseAffinity: 80,
    rewardBonus: 0,
    humiliation: 0,
    appearance: {
      headgear: 'iron_helm',
      chestArmor: 'bronze_plate',
      shoulderPads: 'terracotta',
      weapon: 'sword_shield',
      cloak: 'obsidian',
      primaryTint: 0xc29340,
      wearSeed: 88,
    },
  },
  {
    id: 'gen_pengyue',
    name: '彭越',
    title: '游击之祖',
    surname: '彭',
    rarity: 'SR',
    commandCap: 300,
    might: 84,
    intellect: 88,
    virtue: 'cunning',
    aptitude: { shield: 'B', spear: 'A', archer: 'A', cavalry: 'A', scout: 'S' },
    preferredClass: 'scout',
    strategistSkill: 'cut_supply',
    strategistSkillName: '绝道焚粮',
    strategistDesc: '专精截断敌军粮道与劫掠商队，大幅削减目标余粮。',
    faction: 'player',
    owned: false,
    baseAffinity: 60,
    rewardBonus: 0,
    humiliation: 0,
    appearance: {
      headgear: 'scout_cowl',
      chestArmor: 'lamellar',
      shoulderPads: 'none',
      weapon: 'scout_blade',
      cloak: 'obsidian',
      primaryTint: 0x6f7c62,
      wearSeed: 99,
    },
  },
  {
    id: 'gen_simacuo',
    name: '司马错',
    title: '伐蜀定鼎',
    surname: '司',
    rarity: 'SR',
    commandCap: 340,
    might: 86,
    intellect: 85,
    virtue: 'righteous',
    aptitude: { shield: 'A', spear: 'S', archer: 'A', cavalry: 'A', scout: 'B' },
    preferredClass: 'spear',
    strategistSkill: 'war_drums',
    strategistSkillName: '长驱直入',
    strategistDesc: '鼓舞军威，强化长矛阵面对敌军骑兵的穿透伤害。',
    faction: 'player',
    owned: false,
    baseAffinity: 75,
    rewardBonus: 0,
    humiliation: 0,
    appearance: {
      headgear: 'infantry_cap',
      chestArmor: 'lamellar',
      shoulderPads: 'terracotta',
      weapon: 'spear',
      cloak: 'none',
      primaryTint: 0x99805a,
      wearSeed: 101,
    },
  },
  // ---- 敌国名将（可于战败收编，触发“归心值”与“隐忍待叛”博弈） ----
  {
    id: 'gen_pangjuan',
    name: '庞涓',
    title: '大魏上将军',
    surname: '庞',
    rarity: 'SR',
    commandCap: 350,
    might: 89,
    intellect: 82,
    virtue: 'cunning',
    aptitude: { shield: 'A', spear: 'S', archer: 'A', cavalry: 'A', scout: 'B' },
    preferredClass: 'spear',
    strategistSkill: 'fire_attack',
    strategistSkillName: '魏武卒阵',
    strategistDesc: '精锐重步突击并施放火攻。',
    faction: 'wei',
    owned: false,
    baseAffinity: 36,
    rewardBonus: 0,
    humiliation: 28,
    appearance: {
      headgear: 'iron_helm',
      chestArmor: 'bronze_plate',
      shoulderPads: 'terracotta',
      weapon: 'halberd',
      cloak: 'obsidian',
      primaryTint: 0x3f7fb8,
      wearSeed: 201,
    },
  },
  {
    id: 'gen_xiangyan',
    name: '项燕',
    title: '荆楚柱国',
    surname: '项',
    rarity: 'SSR',
    commandCap: 420,
    might: 95,
    intellect: 86,
    virtue: 'righteous',
    aptitude: { shield: 'A', spear: 'S', archer: 'A', cavalry: 'S', scout: 'A' },
    preferredClass: 'cavalry',
    strategistSkill: 'ambush_surge',
    strategistSkillName: '楚虽三户',
    strategistDesc: '怒涛般反击突袭，宁折不弯。',
    faction: 'chu',
    owned: false,
    baseAffinity: 32,
    rewardBonus: 0,
    humiliation: 38,
    appearance: {
      headgear: 'general_crest',
      chestArmor: 'bronze_plate',
      shoulderPads: 'bronze_beast',
      weapon: 'lance',
      cloak: 'crimson',
      primaryTint: 0xc8453a,
      wearSeed: 202,
    },
  },
  {
    id: 'gen_limu',
    name: '李牧',
    title: '武安名将',
    surname: '李',
    rarity: 'SSR',
    commandCap: 430,
    might: 94,
    intellect: 95,
    virtue: 'righteous',
    aptitude: { shield: 'S', spear: 'S', archer: 'S', cavalry: 'S', scout: 'S' },
    preferredClass: 'archer',
    strategistSkill: 'decoy_banner',
    strategistSkillName: '坚壁诱敌',
    strategistDesc: '深沟高垒、疑兵诱敌，令强敌折戟沉沙。',
    faction: 'zhao',
    owned: false,
    baseAffinity: 35,
    rewardBonus: 0,
    humiliation: 35,
    appearance: {
      headgear: 'general_crest',
      chestArmor: 'bronze_plate',
      shoulderPads: 'bronze_beast',
      weapon: 'crossbow',
      cloak: 'jade',
      primaryTint: 0x3b9b78,
      wearSeed: 203,
    },
  },
];

export class GeneralSystem {
  public generals: General[] = [];
  public gachaPullCount = 0;

  constructor() {
    this.reset(20);
  }

  public reset(initialPrestige: number): void {
    this.gachaPullCount = 0;
    this.generals = INITIAL_GENERAL_POOL.map((g) => ({
      ...g,
      deployedLegionId: undefined,
      devotion: 60,
      loyaltyState: 'obedient',
    }));
    this.recomputeAllDevotion(initialPrestige);
  }

  public getById(id: string): General | undefined {
    return this.generals.find((g) => g.id === id);
  }

  public getOwnedGenerals(): General[] {
    return this.generals.filter((g) => g.owned && g.faction === 'player');
  }

  /**
   * 严格执行归心值公式：
   * 归心值 = 基础相性 + 主公声望修正 + 赏赐优待 - 战败屈辱度 - 主公恶名惩罚
   */
  public computeDevotion(g: General, prestige: number): {
    devotion: number;
    state: LoyaltyState;
    prestigeMod: number;
    infamyPenalty: number;
  } {
    // 德望正向加成
    let prestigeMod = prestige > 0 ? Math.round(prestige * 0.28) : 0;
    if (g.virtue === 'righteous' && prestige > 0) prestigeMod = Math.round(prestige * 0.36);

    // 恶名惩罚：仁义之将对恶名极度敏感，诡道之将敏感度减半
    let infamyPenalty = 0;
    if (prestige < 0) {
      const absInf = Math.abs(prestige);
      const mult = g.virtue === 'righteous' ? 0.65 : g.virtue === 'hegemon' ? 0.35 : 0.18;
      infamyPenalty = Math.round(absInf * mult);
    }

    const raw = g.baseAffinity + prestigeMod + g.rewardBonus - g.humiliation - infamyPenalty;
    const devotion = Math.max(0, Math.min(100, raw));
    const state: LoyaltyState =
      devotion >= 70 ? 'sworn' : devotion >= 30 ? 'obedient' : 'biding_rebel';

    return { devotion, state, prestigeMod, infamyPenalty };
  }

  public recomputeAllDevotion(prestige: number): void {
    for (const g of this.generals) {
      const res = this.computeDevotion(g, prestige);
      g.devotion = res.devotion;
      g.loyaltyState = res.state;
    }
  }

  /** 抽卡招募将领（保底 + 可获未拥有历史名将或过程化精锐偏将） */
  public pullGacha(prestige: number): { general: General; isDuplicate: boolean } {
    this.gachaPullCount++;
    const unowned = this.generals.filter((g) => !g.owned && g.faction === 'player');
    if (unowned.length > 0) {
      // 优先抽取未拥有的历史名将
      const pickIdx = Math.floor(Math.random() * unowned.length);
      const picked = unowned[pickIdx];
      picked.owned = true;
      picked.faction = 'player';
      const res = this.computeDevotion(picked, prestige);
      picked.devotion = res.devotion;
      picked.loyaltyState = res.state;
      return { general: picked, isDuplicate: false };
    }

    // 全部史实名将抽齐后，使用模块化兵马俑库过程化生成偏将（统御 >= 180）
    const surnames = ['赵', '孙', '周', '吴', '郑', '冯', '卫', '韩', '杨', '秦', '樊', '夏'];
    const given = ['破虏', '定远', '伏波', '长平', '平阳', '武城', '靖边', '镇岳'];
    const classes: General['preferredClass'][] = ['shield', 'spear', 'archer', 'cavalry', 'scout'];
    const s = surnames[Math.floor(Math.random() * surnames.length)];
    const gn = given[Math.floor(Math.random() * given.length)];
    const cls = classes[Math.floor(Math.random() * classes.length)];
    const procGen: General = {
      id: `gen_proc_${Date.now()}_${Math.floor(Math.random() * 999)}`,
      name: `${s}${gn}`,
      title: '校尉偏将',
      surname: s,
      rarity: Math.random() > 0.72 ? 'SR' : 'R',
      commandCap: 220 + Math.floor(Math.random() * 140),
      might: 72 + Math.floor(Math.random() * 18),
      intellect: 68 + Math.floor(Math.random() * 20),
      virtue: Math.random() > 0.5 ? 'righteous' : 'hegemon',
      aptitude: { shield: 'A', spear: 'A', archer: 'A', cavalry: 'A', scout: 'A', [cls]: 'S' },
      preferredClass: cls,
      strategistSkill: cls === 'scout' ? 'decoy_banner' : 'war_drums',
      strategistSkillName: cls === 'scout' ? '轻骑疑兵' : '金鼓齐鸣',
      strategistDesc: '战场即时发动校尉战法，振奋士气或迷惑敌阵。',
      faction: 'player',
      owned: true,
      baseAffinity: 68,
      rewardBonus: 0,
      humiliation: 0,
      devotion: 70,
      loyaltyState: 'sworn',
      appearance: {
        headgear: cls === 'scout' ? 'scout_cowl' : 'infantry_cap',
        chestArmor: 'lamellar',
        shoulderPads: 'terracotta',
        weapon: cls === 'archer' ? 'crossbow' : cls === 'cavalry' ? 'lance' : 'spear',
        cloak: 'none',
        primaryTint: 0xb88b44,
        wearSeed: Math.floor(Math.random() * 1000),
      },
    };
    const res = this.computeDevotion(procGen, prestige);
    procGen.devotion = res.devotion;
    procGen.loyaltyState = res.state;
    this.generals.push(procGen);
    return { general: procGen, isDuplicate: false };
  }

  /** 战败收编敌将（带战败屈辱度，低归心值将进入“隐忍待叛”态！） */
  public captureAndRecruitGeneral(
    generalId: string,
    fromFaction: FactionId,
    humiliation: number,
    prestige: number
  ): General | null {
    const g = this.getById(generalId);
    if (!g) return null;
    g.faction = 'player';
    g.owned = true;
    g.capturedFrom = fromFaction;
    g.humiliation = humiliation;
    g.deployedLegionId = undefined;
    const res = this.computeDevotion(g, prestige);
    g.devotion = res.devotion;
    g.loyaltyState = res.state;
    return g;
  }

  /** 赏赐优待提升归心值 */
  public rewardGeneral(generalId: string, amount: number, prestige: number): General | null {
    const g = this.getById(generalId);
    if (!g || g.faction !== 'player') return null;
    g.rewardBonus = Math.min(45, g.rewardBonus + amount);
    g.humiliation = Math.max(0, g.humiliation - 6);
    const res = this.computeDevotion(g, prestige);
    g.devotion = res.devotion;
    g.loyaltyState = res.state;
    return g;
  }
}
