// ============================================================================
// 3A 沉浸式汉风丝绢五大策略弹窗（零 Emoji + 名将工笔肖像卡片 + 完整策略闭环）
// ============================================================================

import { audioEngine } from '../engine/AudioEngine';
import { FORMATION_META, UNIT_CLASS_META } from '../engine/CombatEngine';
import { GameEngine } from '../engine/GameEngine';
import { textureFactory } from '../engine/ProceduralTextureFactory';
import { FormationType, PendingDecision, UnitClass } from '../types/game';
import { ICONS } from './SvgIcons';

export type ModalTabId = 'generals' | 'research' | 'diplomacy' | 'city' | 'reports' | 'ui_themes' | null;

export type UiThemeId = 'wyxs_bronze' | 'tw3k_ink' | 'qin_imperial' | 'jade_celadon';

export const UI_THEMES: Array<{
  id: UiThemeId;
  name: string;
  refGame: string;
  palette: [string, string, string];
  desc: string;
}> = [
  {
    id: 'wyxs_bronze',
    name: '玄墨青铜 · 霸王仪制',
    refGame: '黑曜鎏金',
    palette: ['#14110e', '#d9ab54', '#42b88d'],
    desc: '深邃玄黑琉璃底衬配磨砂青铜鎏金细边，视野通透开阔，战局信息一目了然。',
  },
  {
    id: 'tw3k_ink',
    name: '绢本工笔 · 史官舆图',
    refGame: '古籍宣纸',
    palette: ['#e8ddc4', '#9c3426', '#241b14'],
    desc: '仿秦汉绢本泛黄古籍与朱砂篆印，焦墨文字配竹简质感卷轴，尽显史诗厚重气韵。',
  },
  {
    id: 'qin_imperial',
    name: '赤金玉玺 · 秦廷重器',
    refGame: '皇权漆金',
    palette: ['#300f0d', '#f5c65c', '#c43c30'],
    desc: '玄红汉漆底衬搭配重工锻金边框与战鼓赤金圆印，王师出征威严肃杀。',
  },
  {
    id: 'jade_celadon',
    name: '青绿翡翠 · 山河画卷',
    refGame: '石青翠玉',
    palette: ['#0f2624', '#7ce3bf', '#f0dfaa'],
    desc: '石青碧玉底衬佐以金箔微光勾线，与真实青绿山河沙盘融为一体，清雅护眼。',
  },
];

export class ModalViews {
  private root: HTMLElement;
  private engine: GameEngine;
  public activeTab: ModalTabId = null;
  private lastGachaResultText = '';

  private draftCommanderId = '';
  private draftStrategistId = '';
  private draftClass: UnitClass = 'spear';
  private draftFormation: FormationType = 'wedge';
  private draftSoldiers = 160;
  private draftSiege: '' | 'ladder' | 'ram' | 'trebuchet' = 'trebuchet';

  constructor(root: HTMLElement, engine: GameEngine) {
    this.root = root;
    this.engine = engine;
  }

  public open(tab: ModalTabId): void {
    this.activeTab = tab;
    if (tab) audioEngine.playChime(587.33);
    this.render();
  }

  public render(): void {
    if (this.engine.pendingDecision) {
      this.renderDecisionModal(this.engine.pendingDecision);
      return;
    }
    if (!this.activeTab) {
      this.root.innerHTML = '';
      return;
    }

    let title = '';
    let icon = '';
    let contentHtml = '';
    if (this.activeTab === 'generals') {
      title = '点将台 · 名将招贤、军师编队与自由分兵';
      icon = ICONS.sword;
      contentHtml = this.buildGeneralsHtml();
    } else if (this.activeTab === 'research') {
      title = '大秦研究院 · 四线战略科技树';
      icon = ICONS.scroll;
      contentHtml = this.buildResearchHtml();
    } else if (this.activeTab === 'diplomacy') {
      title = '礼法外交 · 德望恶名、诈降诡道与归心监控';
      icon = ICONS.scale;
      contentHtml = this.buildDiplomacyHtml();
    } else if (this.activeTab === 'city') {
      title = '营建城防 · 四资源阶梯消耗与包铁城防';
      icon = ICONS.citadel;
      contentHtml = this.buildCityHtml();
    } else if (this.activeTab === 'reports') {
      title = '兵法战报录 · 战术归因与掠夺实录';
      icon = ICONS.report;
      contentHtml = this.buildReportsHtml();
    } else if (this.activeTab === 'ui_themes') {
      title = '御制仪轨 · 界面画风切换';
      icon = ICONS.compass;
      contentHtml = this.buildThemesHtml();
    }

    this.root.innerHTML = `
      <div class="modal-backdrop" id="modal-backdrop">
        <div class="modal-window">
          <div class="modal-header">
            <h2 class="modal-title serif-title">${icon}<span>${title}</span></h2>
            <button class="btn-imperial sm" id="modal-close-btn">关闭</button>
          </div>
          <div class="modal-body">${contentHtml}</div>
        </div>
      </div>
    `;

    this.bindModalEvents();
  }

  private renderDecisionModal(dec: PendingDecision): void {
    this.root.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-window" style="max-width:560px">
          <div class="modal-header">
            <h2 class="modal-title serif-title">${ICONS.scale}<span>${dec.title}</span></h2>
          </div>
          <div class="modal-body">
            <div style="color:var(--gold);font-weight:700">${dec.subtitle}</div>
            <div class="formula-box" style="white-space:pre-line">${dec.detail}</div>
            <div style="display:flex;flex-direction:column;gap:8px;margin-top:6px">
              ${dec.options
                .map(
                  (o) => `
                <button class="btn-imperial ${o.tone === 'ruthless' ? 'crimson' : o.tone === 'virtue' ? 'jade' : ''}"
                  data-decision-opt="${o.id}" style="justify-content:space-between;padding:11px 15px;text-align:left">
                  <div>
                    <div style="font-size:14px;font-weight:700">${o.label}</div>
                    <div style="font-size:11px;opacity:0.84;margin-top:2px">${o.sublabel}</div>
                  </div>
                  <span class="serif-title">决断 →</span>
                </button>`
                )
                .join('')}
            </div>
          </div>
        </div>
      </div>
    `;

    this.root.querySelectorAll<HTMLButtonElement>('[data-decision-opt]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.engine.resolveDecision(btn.dataset.decisionOpt!);
        this.render();
      });
    });
  }

  private buildGeneralsHtml(): string {
    const owned = this.engine.generals.getOwnedGenerals();
    const idleGens = owned.filter((g) => !g.deployedLegionId);
    if (!idleGens.some((g) => g.id === this.draftCommanderId)) {
      this.draftCommanderId = idleGens[0]?.id ?? '';
    }
    if (!owned.some((g) => g.id === this.draftStrategistId)) {
      this.draftStrategistId = owned[0]?.id ?? '';
    }
    const quota = this.engine.economy.getQuotaSplit(this.engine.legions);

    return `
      <div class="sub-card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
          <div>
            <strong class="serif-title" style="color:var(--gold-light);font-size:15px">总部队编制份额与斥候占比</strong>
            <span style="color:var(--muted);margin-left:8px;font-size:12px">斥候严格占用总编制，支持极端【100%全训斥候】制信息权流派</span>
          </div>
          <button class="btn-imperial gold sm" id="btn-all-scout-100">一键 100% 全训斥候</button>
        </div>
        <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">
          <span>斥候配额占比：<strong class="tabular" style="color:#5ef2d6">${this.engine.economy.scoutQuotaPercent}%</strong></span>
          <input type="range" id="scout-pct-slider" min="0" max="100" step="5" value="${this.engine.economy.scoutQuotaPercent}" style="flex:1;min-width:160px" />
          <span class="tabular" style="font-size:12px">总编制 ${quota.deployedTotal}/${quota.totalQuota}（主力 ${quota.deployedMain}/${quota.mainQuota} · 斥候 ${quota.deployedScouts}/${quota.scoutQuota}）</span>
        </div>
      </div>

      <div class="grid-2">
        <div class="sub-card">
          <div style="display:flex;justify-content:space-between;align-items:center">
            <strong class="serif-title" style="font-size:16px;color:var(--gold-light)">名将招贤坛（兵马俑精修名将库）</strong>
            <span class="status-chip">已招贤 ${this.engine.generals.gachaPullCount} 次</span>
          </div>
          <div style="color:var(--muted);font-size:12px;line-height:1.5">
            招募韩信、霍去病、张良、王翦、彭越等秦汉名将，自带专属姓氏将旗与军师技，立可率 ≥100 人独立分兵出征。
          </div>
          <div style="display:flex;gap:8px;margin-top:4px">
            <button class="btn-imperial gold" id="btn-gacha-1">招贤一抽（300粮）</button>
            <button class="btn-imperial" id="btn-gacha-3">三连急召（800粮）</button>
          </div>
          ${this.lastGachaResultText ? `<div class="formula-box" style="margin-top:4px">${this.lastGachaResultText}</div>` : ''}
        </div>

        <div class="sub-card">
          <strong class="serif-title" style="font-size:16px;color:var(--gold-light)">分兵出征编组（主将 + 军师位）</strong>
          ${
            idleGens.length === 0
              ? `<div style="color:#ff9e8a;font-size:12px">当前所有己方将领皆已出征，请在左侧【名将招贤坛】招贤或战败收编敌将。</div>`
              : `
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-size:12px">
              <label>主将（出征）：
                <select id="sel-commander" style="width:100%;margin-top:3px">
                  ${idleGens.map((g) => `<option value="${g.id}" ${g.id === this.draftCommanderId ? 'selected' : ''}>${g.name}（统御${g.commandCap}·${g.rarity}）</option>`).join('')}
                </select>
              </label>
              <label>军师位（即时战法）：
                <select id="sel-strategist" style="width:100%;margin-top:3px">
                  ${owned.map((g) => `<option value="${g.id}" ${g.id === this.draftStrategistId ? 'selected' : ''}>${g.name}·${g.strategistSkillName}</option>`).join('')}
                </select>
              </label>
              <label>兵种编制：
                <select id="sel-class" style="width:100%;margin-top:3px">
                  ${(Object.keys(UNIT_CLASS_META) as UnitClass[]).map((k) => `<option value="${k}" ${k === this.draftClass ? 'selected' : ''}>${UNIT_CLASS_META[k].name}（铁${UNIT_CLASS_META[k].ironCostPer100}/百人）</option>`).join('')}
                </select>
              </label>
              <label>初始阵形：
                <select id="sel-formation" style="width:100%;margin-top:3px">
                  ${(Object.keys(FORMATION_META) as FormationType[]).map((k) => `<option value="${k}" ${k === this.draftFormation ? 'selected' : ''}>${FORMATION_META[k].name}</option>`).join('')}
                </select>
              </label>
              <label>兵力（强制 ≥100人）：
                <input type="number" id="inp-soldiers" min="100" max="500" step="20" value="${this.draftSoldiers}" style="width:100%;margin-top:3px" />
              </label>
              <label>随军攻城器械：
                <select id="sel-siege" style="width:100%;margin-top:3px">
                  <option value="trebuchet" ${this.draftSiege === 'trebuchet' ? 'selected' : ''}>投石车（破墙+85% · 木铁）</option>
                  <option value="ram" ${this.draftSiege === 'ram' ? 'selected' : ''}>冲车（破门+55% · 木）</option>
                  <option value="ladder" ${this.draftSiege === 'ladder' ? 'selected' : ''}>云梯（登城+35% · 木）</option>
                  <option value="" ${this.draftSiege === '' ? 'selected' : ''}>轻装不带器械</option>
                </select>
              </label>
            </div>
            <button class="btn-imperial gold" id="btn-dispatch-legion" style="margin-top:4px">${ICONS.sword}<span>鸣角出城 · 组建独立军团</span></button>
          `
          }
        </div>
      </div>

      <div class="grid-3">
        ${owned
          .map(
            (g) => `
          <div class="sub-card ${g.loyaltyState === 'biding_rebel' ? 'biding' : g.loyaltyState === 'sworn' ? 'sworn' : ''}">
            <div class="general-card-row">
              <div class="general-portrait-lg">
                <img src="${textureFactory.getGeneralPortraitDataURL(g)}" alt="${g.name}" />
              </div>
              <div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:4px">
                <div style="display:flex;justify-content:space-between;align-items:center">
                  <strong class="serif-title" style="font-size:15px;color:var(--gold-light)">${g.name}</strong>
                  <span class="rarity-${g.rarity}">${g.rarity}</span>
                </div>
                <div style="font-size:11px;color:var(--muted)">${g.title} · 统御 ${g.commandCap}</div>
                <div style="font-size:11px;color:#dfd0b4" class="tabular">武略 <strong>${g.might}</strong> · 智谋 <strong>${g.intellect}</strong></div>
                <div style="display:flex;justify-content:space-between;align-items:center;font-size:11px">
                  <span>归心 <strong>${g.devotion}</strong></span>
                  <span class="status-chip ${g.loyaltyState === 'biding_rebel' ? 'combat' : ''}">
                    ${g.deployedLegionId ? '出征中' : '待命'}
                  </span>
                </div>
              </div>
            </div>
            <div style="font-size:11px;color:var(--gold);border-top:1px solid rgba(212,168,88,0.16);padding-top:6px">
              军师技【${g.strategistSkillName}】：<span style="color:#d6c7a9">${g.strategistDesc}</span>
            </div>
          </div>`
          )
          .join('')}
      </div>
    `;
  }

  private buildResearchHtml(): string {
    const branches: Array<{ key: 'military' | 'infra' | 'trade' | 'intel'; title: string; color: string }> = [
      { key: 'military', title: '军事阵法', color: '#f0be60' },
      { key: 'infra', title: '农工基建', color: '#64d9ad' },
      { key: 'trade', title: '商贸外交', color: '#7cc4f5' },
      { key: 'intel', title: '情报诡道', color: '#d494ff' },
    ];

    return `
      <div class="grid-2">
        ${branches
          .map((br) => {
            const nodes = this.engine.economy.techs.filter((t) => t.branch === br.key);
            return `
              <div class="sub-card">
                <strong class="serif-title" style="font-size:16px;color:${br.color}">${br.title}</strong>
                ${nodes
                  .map(
                    (t) => `
                  <div style="padding:9px;border-radius:6px;background:rgba(0,0,0,0.34);border:1px solid rgba(212,168,88,0.2)">
                    <div style="display:flex;justify-content:space-between;align-items:center">
                      <strong style="color:#fff4dc">${t.name}</strong>
                      <span class="status-chip tabular">Lv.${t.level} / ${t.maxLevel}</span>
                    </div>
                    <div style="font-size:11.5px;color:var(--muted);margin:5px 0">${t.effectDesc}</div>
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap">
                      <span style="font-size:11px;color:#d8c498" class="tabular">
                        ${t.level >= t.maxLevel ? '已达巅峰' : `粮${t.cost.grain} · 木${t.cost.wood} · 铁${t.cost.iron} · 石${t.cost.stone}`}
                      </span>
                      ${
                        t.level < t.maxLevel
                          ? `<button class="btn-imperial sm gold" data-upgrade-tech="${t.id}">研习突破</button>`
                          : `<span style="color:#6ee0b4;font-size:11px">已满级</span>`
                      }
                    </div>
                  </div>`
                  )
                  .join('')}
              </div>`;
          })
          .join('')}
      </div>
    `;
  }

  private buildDiplomacyHtml(): string {
    const p = this.engine.prestige;
    const prestigeTitle =
      p >= 50 ? '仁德昭彰（招降与商贸大增）' : p >= 10 ? '礼法尚存（民心安稳）' : p >= -20 ? '权谋霸道' : '恶名远播（高义部下离心）';
    const owned = this.engine.generals.getOwnedGenerals();
    const enemyCities = this.engine.cities.filter((c) => c.faction !== 'player');

    return `
      <div class="grid-2">
        <div class="sub-card">
          <strong class="serif-title" style="font-size:16px;color:var(--gold-light)">天命声望仪（德望 ↔ 恶名）</strong>
          <div style="font-size:15px;font-weight:700;color:${p >= 0 ? '#6ee0b4' : '#ff7b6b'}">当前声望：${p} · ${prestigeTitle}</div>
          <div class="formula-box">
            <strong>归心值状态机：</strong>归心值 = 基础相性 + 声望修正 + 赏赐优待 − 战败屈辱度 − 恶名惩罚<br/>
            • ≥70 <strong>死战效忠</strong>（攻击+8%） · 30~69 观望依附 · &lt;30 <strong style="color:#ff7b6b">隐忍待叛</strong>（关键战役阵前倒戈）
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button class="btn-imperial jade sm" id="btn-civic-relief">开仓赈灾（-350粮 / +15德望）</button>
            <button class="btn-imperial crimson sm" id="btn-demo-rebel">演武：触发低归心阵前倒戈</button>
          </div>
        </div>

        <div class="sub-card">
          <strong class="serif-title" style="font-size:16px;color:#d9a6ff">诸侯休战监控与诈降对抗</strong>
          <div style="font-size:11.5px;color:var(--muted)">
            诈降成功率由【主帅智谋 + 斥候渗透度 + 情报科技】与【敌帅防备】实时对抗；成功则里应外合开城门，败露则反中埋伏。
          </div>
          ${enemyCities
            .map(
              (c) => `
            <div style="padding:8px 10px;border-radius:6px;background:rgba(0,0,0,0.3);border:1px solid rgba(212,168,88,0.22);display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
              <div>
                <strong>${c.name}</strong>
                <span class="status-chip" style="margin-left:6px">${c.truceRemainingSec > 0 ? `休战 ${Math.ceil(c.truceRemainingSec)}s (破约仅掠20%)` : '可宣战 (常规掠60%)'}</span>
                <div style="font-size:11px;color:var(--muted);margin-top:2px">
                  ${c.scoutedTimer > 0 ? `斥候已探明：守军 ${c.garrison} / 存粮 ${Math.round(c.stockpile.grain)}` : '未斥候渗透（派斥候靠近可大幅提升诈降胜算）'}
                </div>
              </div>
              <button class="btn-imperial sm crimson" data-feign-city="${c.id}">发起诈降 (-18声望)</button>
            </div>`
            )
            .join('')}
        </div>
      </div>

      <strong class="serif-title" style="font-size:16px;color:var(--gold-light)">麾下将领与战败收编附庸 · 归心监控台</strong>
      <div class="grid-3">
        ${owned
          .map((g) => {
            const calc = this.engine.generals.computeDevotion(g, this.engine.prestige);
            return `
            <div class="sub-card ${calc.state === 'biding_rebel' ? 'biding' : calc.state === 'sworn' ? 'sworn' : ''}">
              <div class="general-card-row">
                <div class="general-portrait-lg" style="width:52px;height:52px">
                  <img src="${textureFactory.getGeneralPortraitDataURL(g)}" alt="${g.name}" />
                </div>
                <div style="flex:1">
                  <div style="display:flex;justify-content:space-between;align-items:center">
                    <strong>${g.name} ${g.capturedFrom ? '<span class="status-chip warn">战败收编</span>' : ''}</strong>
                    <strong class="tabular" style="color:${calc.state === 'biding_rebel' ? '#ff6e5e' : calc.state === 'sworn' ? '#6ee0b4' : '#f2c86b'}">
                      归心 ${calc.devotion}
                    </strong>
                  </div>
                  <div style="font-size:10.5px;color:#cfc2a8;line-height:1.45;margin-top:3px">
                    相性(${g.baseAffinity}) + 德望(${calc.prestigeMod}) + 赏赐(${g.rewardBonus}) − 屈辱(${g.humiliation}) − 恶名(${calc.infamyPenalty})
                  </div>
                </div>
              </div>
              <div style="display:flex;justify-content:space-between;align-items:center">
                <span class="status-chip ${calc.state === 'biding_rebel' ? 'combat' : ''}">
                  ${calc.state === 'biding_rebel' ? '隐忍待叛（危）' : calc.state === 'sworn' ? '死战效忠' : '观望依附'}
                </span>
                <button class="btn-imperial sm" data-reward-gen="${g.id}">赏赐安抚（220粮）</button>
              </div>
            </div>`;
          })
          .join('')}
      </div>
    `;
  }

  private buildCityHtml(): string {
    const cap = this.engine.cities.find((c) => c.faction === 'player');
    return `
      <div class="formula-box">
        <strong>即建城防 + 四资源严苛阶梯耗材：</strong><br/>
        • 内政与城防升级<strong>即刻竣工</strong>，零漫长读条等待。<br/>
        • <strong>初级城墙（Lv.1→2）仅耗石料</strong>；升至 <strong>Lv.3+ 包铁城防</strong>强制加入<strong>生铁 + 石料</strong>，且 3D 城池同步演化为锻铁铆钉城墙！
      </div>
      <div class="grid-2">
        ${this.engine.economy.buildings
          .map(
            (b) => `
          <div class="sub-card">
            <div style="display:flex;justify-content:space-between;align-items:center">
              <strong class="serif-title" style="font-size:16px;color:var(--gold-light)">${b.name}</strong>
              <span class="status-chip tabular">Lv.${b.level} / ${b.maxLevel}</span>
            </div>
            <div style="font-size:12px;color:#d8cbb0">${b.desc}</div>
            <div style="font-size:11px;color:var(--gold)">${b.tierNote}</div>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-top:4px;flex-wrap:wrap;gap:6px">
              <span style="font-size:11px;color:var(--muted)" class="tabular">
                ${
                  b.level >= b.maxLevel
                    ? '已达满级'
                    : `粮${b.cost.grain} · 木${b.cost.wood} · <strong style="color:${b.cost.iron > 0 ? '#88d4ff' : 'inherit'}">铁${b.cost.iron}</strong> · 石${b.cost.stone}`
                }
              </span>
              ${
                b.level < b.maxLevel
                  ? `<button class="btn-imperial sm gold" data-upgrade-bld="${b.id}">即时竣工升级</button>`
                  : `<span style="color:#6ee0b4;font-size:11px">满级</span>`
              }
            </div>
          </div>`
          )
          .join('')}
      </div>
      ${
        cap
          ? `<div style="font-size:12px;color:var(--muted)">主城【${cap.name}】：城墙耐久 ${cap.wallHp}/${cap.maxWallHp}（Lv.${cap.wallLevel} ${cap.wallLevel >= 3 ? '包铁铆钉城防' : '夯土石城'}） · 基础仓库防清零保护量 ${cap.protectedFloor}</div>`
          : ''
      }
    `;
  }

  private buildReportsHtml(): string {
    const reports = this.engine.battleReports;
    if (reports.length === 0) {
      return `
        <div class="formula-box">
          尚无完整战报。请在沙盘上拖拽军团箭头发起侧翼包抄、密林伏击或攻打敌城，也可在右上角【演武测试台】一键体验密林伏击或隐忍倒戈。
        </div>`;
    }
    return reports
      .slice(0, 15)
      .map(
        (r) => `
      <div class="sub-card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px">
          <strong class="serif-title" style="color:var(--gold-light);font-size:15px">${r.title}</strong>
          <span class="status-chip tabular">${r.timestamp} · 声望 ${r.prestigeDelta >= 0 ? '+' : ''}${r.prestigeDelta}</span>
        </div>
        <div style="font-size:12px;color:#e6dac2">${r.summary}</div>
        <div class="formula-box">
          <strong>兵法公式归因：</strong>
          基础攻(${r.formulaBreakdown.baseAttack}) × (1 + 克制 ${Math.round(r.formulaBreakdown.kCounter * 100)}%) × (1 + 高差地形 ${Math.round(r.formulaBreakdown.kElevation * 100)}%) × (1 + 侧背伏击 ${Math.round(r.formulaBreakdown.kFlankAmbush * 100)}%) × 士气(${r.formulaBreakdown.mMorale.toFixed(2)})
          = <strong style="color:#ffd866">综合倍率 ${r.formulaBreakdown.finalMultiplier}×</strong>
          <div style="margin-top:5px;display:flex;gap:5px;flex-wrap:wrap">
            ${r.formulaBreakdown.tags.map((t) => `<span class="status-chip">${t}</span>`).join('')}
          </div>
          ${
            r.loot
              ? `<div style="margin-top:5px;color:#74e6a9">战利品掠夺（上限 ${r.lootPercent}%）：粮+${r.loot.grain} · 木+${r.loot.wood} · 铁+${r.loot.iron} · 石+${r.loot.stone}</div>`
              : ''
          }
        </div>
      </div>`
      )
      .join('');
  }

  private buildThemesHtml(): string {
    const cur = (document.documentElement.getAttribute('data-theme') as UiThemeId) || 'wyxs_bronze';
    return `
      <div class="formula-box">
        点击任意仪制风格即可实时切换全局界面配色与边框质感，无需刷新战局。
      </div>
      <div class="grid-2">
        ${UI_THEMES.map(
          (t) => `
          <div class="sub-card ${cur === t.id ? 'sworn' : ''}" style="cursor:pointer" data-theme-card="${t.id}" data-pick-theme="${t.id}">
            <div style="display:flex;justify-content:space-between;align-items:center">
              <strong class="serif-title" style="font-size:16px;color:var(--gold-light)">${t.name}</strong>
              <span class="status-chip" data-theme-badge="${t.id}">${cur === t.id ? '当前启用' : t.refGame}</span>
            </div>
            <div style="display:flex;gap:8px;align-items:center;margin:4px 0">
              ${t.palette.map((c) => `<span style="width:28px;height:14px;border-radius:3px;background:${c};border:1px solid rgba(255,255,255,0.35);display:inline-block"></span>`).join('')}
            </div>
            <div style="font-size:12px;color:var(--parchment);line-height:1.55">${t.desc}</div>
            <button class="btn-imperial sm ${cur === t.id ? 'gold' : ''}" data-theme-btn="${t.id}" data-pick-theme="${t.id}" style="margin-top:4px">
              ${cur === t.id ? '已启用' : '启用此仪制'}
            </button>
          </div>`
        ).join('')}
      </div>
    `;
  }

  private bindModalEvents(): void {
    this.root.querySelector('#modal-close-btn')?.addEventListener('click', () => this.open(null));
    this.root.querySelector('#modal-backdrop')?.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).id === 'modal-backdrop') this.open(null);
    });

    const slider = this.root.querySelector<HTMLInputElement>('#scout-pct-slider');
    slider?.addEventListener('input', () => {
      this.engine.applyScoutQuotaPercent(Number(slider.value), false);
      this.render();
    });
    this.root.querySelector('#btn-all-scout-100')?.addEventListener('click', () => {
      this.engine.applyScoutQuotaPercent(100, true);
      this.render();
    });

    this.root.querySelector('#btn-gacha-1')?.addEventListener('click', () => {
      if (!this.engine.economy.spend({ grain: 300, wood: 0, iron: 0, stone: 0 })) {
        this.engine.addFloatingText(this.engine.camTarget.x, this.engine.camTarget.z, '粮草不足', '#ff6e5e');
        return;
      }
      const res = this.engine.generals.pullGacha(this.engine.prestige);
      audioEngine.playGachaReveal(res.general.rarity === 'SSR');
      this.lastGachaResultText = `招得【${res.general.rarity} · ${res.general.name}（${res.general.title}）】！统御 ${res.general.commandCap}，军师技「${res.general.strategistSkillName}」。`;
      this.render();
    });

    this.root.querySelector('#btn-gacha-3')?.addEventListener('click', () => {
      if (!this.engine.economy.spend({ grain: 800, wood: 0, iron: 0, stone: 0 })) return;
      const pulled = [1, 2, 3].map(() => this.engine.generals.pullGacha(this.engine.prestige).general);
      audioEngine.playGachaReveal(pulled.some((g) => g.rarity === 'SSR'));
      this.lastGachaResultText = `三连急召得将：${pulled.map((g) => `【${g.rarity}·${g.name}】`).join('、')}。`;
      this.render();
    });

    this.root.querySelector<HTMLSelectElement>('#sel-commander')?.addEventListener('change', (e) => {
      this.draftCommanderId = (e.target as HTMLSelectElement).value;
    });
    this.root.querySelector<HTMLSelectElement>('#sel-strategist')?.addEventListener('change', (e) => {
      this.draftStrategistId = (e.target as HTMLSelectElement).value;
    });
    this.root.querySelector<HTMLSelectElement>('#sel-class')?.addEventListener('change', (e) => {
      this.draftClass = (e.target as HTMLSelectElement).value as UnitClass;
    });
    this.root.querySelector<HTMLSelectElement>('#sel-formation')?.addEventListener('change', (e) => {
      this.draftFormation = (e.target as HTMLSelectElement).value as FormationType;
    });
    this.root.querySelector<HTMLInputElement>('#inp-soldiers')?.addEventListener('change', (e) => {
      this.draftSoldiers = Math.max(100, Number((e.target as HTMLInputElement).value) || 100);
    });
    this.root.querySelector<HTMLSelectElement>('#sel-siege')?.addEventListener('change', (e) => {
      this.draftSiege = (e.target as HTMLSelectElement).value as '' | 'ladder' | 'ram' | 'trebuchet';
    });

    this.root.querySelector('#btn-dispatch-legion')?.addEventListener('click', () => {
      const res = this.engine.dispatchNewLegion({
        commanderId: this.draftCommanderId,
        strategistId: this.draftStrategistId || undefined,
        unitClass: this.draftClass,
        formation: this.draftFormation,
        soldiers: this.draftSoldiers,
        siegeEngine: this.draftSiege || undefined,
      });
      this.lastGachaResultText = res.msg;
      if (res.ok) this.open(null);
      else this.render();
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-upgrade-tech]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = this.engine.economy.upgradeTech(btn.dataset.upgradeTech!);
        if (res.ok) audioEngine.playChime(783.99);
        const cap = this.engine.cities.find((c) => c.faction === 'player');
        if (cap && this.engine.economy.getTechLevel('tech_int_tunnel') > 0) {
          cap.hasSecretTunnel = true;
        }
        this.render();
      });
    });

    this.root.querySelector('#btn-civic-relief')?.addEventListener('click', () => {
      this.engine.enactCivicRelief();
      this.render();
    });
    this.root.querySelector('#btn-demo-rebel')?.addEventListener('click', () => {
      const ok = this.engine.triggerRebellionEvent('gen_zhanghan');
      if (!ok) this.engine.triggerRebellionEvent();
      this.open(null);
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-feign-city]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.engine.attemptFeignSurrender(btn.dataset.feignCity!);
        this.open(null);
      });
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-reward-gen]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!this.engine.economy.spend({ grain: 220, wood: 0, iron: 0, stone: 0 })) return;
        this.engine.generals.rewardGeneral(btn.dataset.rewardGen!, 15, this.engine.prestige);
        audioEngine.playChime(659);
        this.render();
      });
    });

    this.root.querySelectorAll<HTMLElement>('[data-pick-theme]').forEach((el) => {
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        const theme = el.dataset.pickTheme as UiThemeId;
        if (theme === 'wyxs_bronze') document.documentElement.removeAttribute('data-theme');
        else document.documentElement.setAttribute('data-theme', theme);
        audioEngine.playChime(659);
        // 原地增量更新卡片选中态，零闪烁、不销毁弹窗 DOM！
        for (const t of UI_THEMES) {
          const isCur = t.id === theme;
          this.root.querySelector(`[data-theme-card="${t.id}"]`)?.classList.toggle('sworn', isCur);
          const badge = this.root.querySelector(`[data-theme-badge="${t.id}"]`);
          if (badge) badge.textContent = isCur ? '当前启用' : t.refGame;
          const btn = this.root.querySelector(`[data-theme-btn="${t.id}"]`);
          if (btn) {
            btn.classList.toggle('gold', isCur);
            btn.textContent = isCur ? '已启用' : '启用此仪制';
          }
        }
      });
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-upgrade-bld]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cap = this.engine.cities.find((c) => c.faction === 'player');
        const res = this.engine.economy.upgradeBuilding(btn.dataset.upgradeBld!, cap);
        if (res.ok) audioEngine.playWarDrum(0.8);
        this.render();
      });
    });
  }
}
