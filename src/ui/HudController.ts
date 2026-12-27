// ============================================================================
// 3A 零抖动响应式主界面 HUD 控制器（遵循 ui-ux-pro-max & threejs-game-ui-designer 最佳实践）
// 架构升级：一次性挂载全部静态按钮与事件监听，仅增量修补数值/进度条/类名，
//           彻底消除每 0.35s 销毁重建 innerHTML 导致的点击丢失、悬停闪烁与滚动重置！
// ============================================================================

import { audioEngine } from '../engine/AudioEngine';
import { FORMATION_META, UNIT_CLASS_META } from '../engine/CombatEngine';
import { GameEngine } from '../engine/GameEngine';
import { textureFactory } from '../engine/ProceduralTextureFactory';
import { FormationType, Legion, WeatherType } from '../types/game';
import { MinimapRenderer } from './Minimap';
import { ModalViews } from './ModalViews';
import { ICONS } from './SvgIcons';

const WEATHER_META: Record<WeatherType, { ico: string; label: string }> = {
  clear: { ico: ICONS.sun, label: '晴朗' },
  fog: { ico: ICONS.fog, label: '大雾' },
  rain: { ico: ICONS.rain, label: '暴雨' },
  winter: { ico: ICONS.snow, label: '严冬冰封' },
};

const ZOOM_LABELS = { tactical: '战术近景', campaign: '战役中景', strategic: '古风舆图' } as const;

const FORM_ICONS: Record<FormationType, string> = {
  wedge: ICONS.formWedge,
  circle: ICONS.formCircle,
  goose: ICONS.formGoose,
  skirmish: ICONS.formSkirmish,
};

export class HudController {
  private hudRoot: HTMLElement;
  private toastRoot: HTMLElement;
  private engine: GameEngine;
  public modals: ModalViews;
  private minimap: MinimapRenderer | null = null;
  private showDemoDrawer = false;

  // 增量修补状态缓存（避免无意义 DOM 重绘）
  private legionCardMap = new Map<string, HTMLElement>();
  private lastWeatherKey = '';
  private lastAudioMuted: boolean | null = null;
  private lastTacticalCommanderId = '';
  private lastTacticalSkillName = '';
  private lastToastAt = new Map<string, number>();

  constructor(hudRoot: HTMLElement, modalRoot: HTMLElement, toastRoot: HTMLElement, engine: GameEngine) {
    this.hudRoot = hudRoot;
    this.toastRoot = toastRoot;
    this.engine = engine;
    this.modals = new ModalViews(modalRoot, engine);
    this.mountSkeleton();
    this.update();
  }

  /** 一次性挂载所有常驻 HUD 控件与事件监听（生命周期内永不重复 innerHTML 破坏点击态） */
  private mountSkeleton(): void {
    this.hudRoot.innerHTML = `
      <header class="hud-top" id="hud-top">
        <div class="dynasty-brand">
          <div class="cinnabar-seal serif-title">秦</div>
          <div>
            <div class="serif-title" style="font-size:16px;font-weight:800;color:var(--gold-light);line-height:1.1">兵法·兴师</div>
            <div class="tabular" id="hud-perf" style="font-size:10px;color:var(--muted)">60 FPS · 兵俑 0</div>
          </div>
        </div>

        <div class="res-bar">
          <div class="res-item" title="粮草（全局底层燃料：驻扎1.0x 行军1.5x 山地泥泞1.8x 激战2.5x）">
            <span class="res-ico">${ICONS.grain}</span>
            <span class="res-val tabular" id="res-grain">0</span>
            <span class="res-rate tabular" id="rate-grain">+0/h</span>
          </div>
          <div class="res-item" title="木材（前期器械、箭塔与商队用材）">
            <span class="res-ico wood">${ICONS.wood}</span>
            <span class="res-val tabular" id="res-wood">0</span>
            <span class="res-rate tabular" id="rate-wood">+0/h</span>
          </div>
          <div class="res-item" title="生铁（重甲精兵与 Lv.3+ 包铁城防必备）">
            <span class="res-ico iron">${ICONS.iron}</span>
            <span class="res-val tabular" id="res-iron">0</span>
            <span class="res-rate tabular" id="rate-iron">+0/h</span>
          </div>
          <div class="res-item" title="石料（初级城墙纯石筑造，高级包铁需石+铁）">
            <span class="res-ico stone">${ICONS.stone}</span>
            <span class="res-val tabular" id="res-stone">0</span>
            <span class="res-rate tabular" id="rate-stone">+0/h</span>
          </div>
        </div>

        <div style="display:flex;align-items:center;gap:6px">
          <div class="prestige-pill" id="hud-prestige-click" title="点击打开礼法外交与部下归心监控">
            <span id="hud-prestige-label" style="font-size:11px;color:#6ee0b4">德望 <strong class="tabular" id="hud-prestige-val">24</strong></span>
            <div class="prestige-track"><div class="prestige-pin" id="hud-prestige-pin" style="left:62%"></div></div>
            <span class="notorious-tag" id="hud-notorious" style="display:none">背信弃义</span>
          </div>
          <button class="btn-imperial sm pill" id="hud-truce-jump" style="display:none" title="休战期内强攻仅掠夺20%并扣40声望">
            ${ICONS.truce}<span id="hud-truce-text"></span>
          </button>
        </div>

        <div class="top-right-tools">
          <button class="btn-imperial sm pill" id="btn-quality-tier" title="一键切换画质档位：电影 / 均衡 / 极速60帧（手机畅玩）">
            <span id="quality-label">均衡</span>
          </button>
          <button class="btn-imperial sm pill" id="btn-ui-themes" title="实时切换 4 套秦汉旗舰画风">风格</button>
          <button class="btn-imperial sm pill" id="btn-cycle-weather" title="切换动态天时天气">
            <span id="weather-ico">${ICONS.sun}</span><span id="weather-label">晴朗</span>
          </button>
          <button class="btn-imperial sm pill" id="btn-cycle-zoom" title="无级缩放：近景战术 / 中景战役 / 远景古风舆图">
            ${ICONS.compass}<span id="zoom-label">战役中景</span>
          </button>
          <button class="btn-imperial sm pill" id="btn-new-seed" title="更换世界种子重塑四层水文地形">
            ${ICONS.seed}<span class="tabular" id="seed-label">#202608</span>
          </button>
          <button class="btn-imperial sm pill" id="btn-toggle-audio" title="战鼓与编钟音效开关">${ICONS.soundOn}</button>
        </div>
      </header>

      <div class="tactical-tip-pill" id="guide-banner">
        <span>按住己方军团拖拽【分兵箭头】包抄 / 密林伏击；右键点地移动，滚轮无级缩放至古风舆图</span>
        <button class="btn-imperial sm pill" id="btn-hide-guide">隐藏</button>
      </div>

      <aside class="hud-left-rail" id="legion-list"></aside>

      <section class="tactical-deck" id="tactical-bar" style="display:none">
        <div class="deck-legion-meta">
          <div class="portrait-frame" style="width:42px;height:42px;border-radius:50%">
            <img id="deck-portrait" src="" alt="" />
          </div>
          <div>
            <div class="serif-title" id="deck-name" style="font-size:15px;font-weight:800;color:var(--gold-light)"></div>
            <div id="deck-sub" style="font-size:10.5px;color:var(--muted)"></div>
          </div>
        </div>
        <div class="formation-wheel">
          ${(['wedge', 'circle', 'goose', 'skirmish'] as FormationType[])
            .map(
              (f) => `
            <button class="btn-imperial formation-btn" data-set-form="${f}" title="${FORMATION_META[f].desc}">
              ${FORM_ICONS[f]}
              <span>${FORMATION_META[f].name.slice(0, 2)}</span>
            </button>`
            )
            .join('')}
        </div>
        <div class="micro-order-pair">
          <button class="btn-imperial sm" id="btn-hold-pos" title="原地驻守卡口（立即停步据险迎敌）">驻守</button>
          <button class="btn-imperial sm" id="btn-recall-cap" title="鸣金回城补给粮草与士气">回城</button>
        </div>
        <button class="strategist-orb" id="btn-strat-skill" title="">
          ${ICONS.flame}
          <span id="deck-skill-label">军师技</span>
        </button>
      </section>

      <aside class="hud-top-right">
        <div class="imperial-panel astrolabe-frame">
          <div style="width:100%;display:flex;justify-content:space-between;align-items:center;padding:0 2px">
            <span class="serif-title" style="color:var(--gold-light);font-size:12px;font-weight:700">三层迷雾舆图</span>
            <span class="tabular" id="mini-explored" style="font-size:10px;color:#5ef2d6">探索 0%</span>
          </div>
          <div class="compass-ring">
            <canvas id="minimap-canvas" width="160" height="160"></canvas>
            <span class="compass-dir n serif-title">北</span>
            <span class="compass-dir s serif-title">南</span>
            <span class="compass-dir w serif-title">西</span>
            <span class="compass-dir e serif-title">东</span>
          </div>
          <div style="width:100%;display:flex;justify-content:space-between;align-items:center;font-size:10px;color:var(--muted);padding:0 2px;margin-top:2px">
            <span class="tabular" id="mini-chunk-coord" style="color:var(--gold-light)">无限区块 [0,0]</span>
            <button class="btn-imperial sm" id="btn-return-cap" style="padding:1px 6px;font-size:10px">返咸阳</button>
          </div>
        </div>

        <div class="imperial-panel demo-drawer" id="demo-drawer">
          <button class="btn-imperial sm" id="btn-demo-expand" style="width:100%">演武测试台 ▾</button>
          <div id="demo-body" style="display:none;flex-direction:column;gap:6px">
            <div style="display:flex;justify-content:space-between;align-items:center">
              <strong class="serif-title" style="color:var(--gold-light);font-size:12px">演武测试台</strong>
              <button class="btn-imperial sm" id="btn-demo-collapse" style="padding:2px 6px">收起 ▴</button>
            </div>
            <div class="demo-grid">
              <button class="btn-imperial sm" id="dm-ambush">密林伏击</button>
              <button class="btn-imperial sm" id="dm-winter">冰封渡江</button>
              <button class="btn-imperial sm" id="dm-fog">大雾迷城</button>
              <button class="btn-imperial sm" id="dm-rain">暴雨禁火</button>
              <button class="btn-imperial sm crimson" id="dm-rebel">隐忍倒戈</button>
              <button class="btn-imperial sm crimson" id="dm-truce">休战破约</button>
            </div>
            <button class="btn-imperial sm gold" id="dm-infinite" style="width:100%">无限地图·飞赴边疆[1,0]</button>
            <button class="btn-imperial sm" id="dm-reveal-fog" style="width:100%">调试：透视全图</button>
          </div>
        </div>
      </aside>

      <nav class="hud-bottom-right">
        <div class="imperial-panel scout-strip" id="scout-wheel">
          <span class="serif-title" style="color:#5ef2d6;font-size:11.5px;font-weight:700;padding:0 4px">斥候</span>
          <button class="btn-imperial sm" id="btn-scout-explore" title="一键派斥候探索未明迷雾与敌城虚实">${ICONS.eye}<span>探雾</span></button>
          <button class="btn-imperial sm" id="btn-scout-decoy" title="迷雾边缘布置假军旗与灶火迷惑敌军">${ICONS.flame}<span>疑兵</span></button>
          <button class="btn-imperial sm" id="btn-scout-raid" title="高速截击敌方贸易商队">${ICONS.horse}<span>劫商</span></button>
          <button class="btn-imperial sm gold" id="btn-scout-full" title="极端流派：100% 全训斥候"><span>全斥100%</span></button>
        </div>
        <div class="imperial-panel scout-strip" id="field-build-strip">
          <span class="serif-title" style="color:var(--gold-light);font-size:11.5px;font-weight:700;padding:0 4px">工程</span>
          <button class="btn-imperial sm" id="btn-build-tower" title="前线即成烽火箭塔（木180/石40）：自动射杀22步内敌军"><span>箭塔</span></button>
          <button class="btn-imperial sm" id="btn-build-barricade" title="前线即成铁箍拒马（木120）：强力迟滞敌方骑兵冲锋"><span>拒马</span></button>
          <button class="btn-imperial sm" id="btn-build-camp" title="前线即成军帐要塞（木150/石120）：26步内友军就地补粮振士气"><span>军帐</span></button>
        </div>
        <div class="imperial-panel portal-dock" id="portal-dock">
          <button class="btn-imperial portal-medallion" data-open-modal="generals">${ICONS.sword}<span>点将台</span></button>
          <button class="btn-imperial portal-medallion" data-open-modal="research">${ICONS.scroll}<span>研究院</span></button>
          <button class="btn-imperial portal-medallion" data-open-modal="diplomacy">${ICONS.scale}<span>礼法外交</span></button>
          <button class="btn-imperial portal-medallion" data-open-modal="city">${ICONS.citadel}<span>营建城防</span></button>
          <button class="btn-imperial portal-medallion" data-open-modal="reports">${ICONS.report}<span>战报录</span></button>
        </div>
      </nav>
    `;

    const mmCanvas = this.hudRoot.querySelector<HTMLCanvasElement>('#minimap-canvas')!;
    this.minimap = new MinimapRenderer(mmCanvas, this.engine);

    this.bindStaticEvents();
  }

  private bindStaticEvents(): void {
    const q = <T extends Element>(sel: string) => this.hudRoot.querySelector<T>(sel);

    // 顶栏按钮事件（绑定一次，永不丢点击）
    q('#hud-prestige-click')?.addEventListener('click', () => this.modals.open('diplomacy'));
    q('#hud-truce-jump')?.addEventListener('click', () => {
      const truceCity = this.engine.cities.find((c) => c.faction !== 'player' && c.truceRemainingSec > 0);
      if (truceCity) this.engine.focusPosition(truceCity.x, truceCity.z, 54);
    });
    q('#btn-quality-tier')?.addEventListener('click', () => {
      this.engine.cycleQualityTier();
    });
    q('#btn-ui-themes')?.addEventListener('click', () => {
      this.modals.open(this.modals.activeTab === 'ui_themes' ? null : 'ui_themes');
    });
    q('#btn-cycle-weather')?.addEventListener('click', () => {
      const order: WeatherType[] = ['clear', 'fog', 'rain', 'winter'];
      const next = order[(order.indexOf(this.engine.weather) + 1) % order.length];
      this.engine.setWeather(next);
    });
    q('#btn-cycle-zoom')?.addEventListener('click', () => {
      const dist = this.engine.zoomTier === 'tactical' ? 68 : this.engine.zoomTier === 'campaign' ? 132 : 34;
      this.engine.camDistance = dist;
    });
    q('#btn-new-seed')?.addEventListener('click', () => {
      const nextSeed = Math.floor(100000 + Math.random() * 899999);
      this.engine.startNewWorld(nextSeed);
    });
    q('#btn-toggle-audio')?.addEventListener('click', () => {
      audioEngine.setMuted(!audioEngine.isMuted());
      this.patchTopBar();
    });

    q('#btn-hide-guide')?.addEventListener('click', () => {
      const gb = q<HTMLElement>('#guide-banner');
      if (gb) gb.style.display = 'none';
    });
    q('#btn-return-cap')?.addEventListener('click', () => this.engine.returnToCapital());

    // 底部战术盘事件
    this.hudRoot.querySelectorAll<HTMLButtonElement>('[data-set-form]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (this.engine.selectedLegionId) {
          this.engine.setLegionFormation(this.engine.selectedLegionId, btn.dataset.setForm as FormationType);
        }
      });
    });
    q('#btn-hold-pos')?.addEventListener('click', () => {
      if (this.engine.selectedLegionId) this.engine.holdPosition(this.engine.selectedLegionId);
    });
    q('#btn-recall-cap')?.addEventListener('click', () => {
      if (this.engine.selectedLegionId) this.engine.recallToCapital(this.engine.selectedLegionId);
    });
    q('#btn-strat-skill')?.addEventListener('click', () => {
      if (this.engine.selectedLegionId) {
        this.engine.triggerStrategistSkill(this.engine.selectedLegionId);
      }
    });

    // 斥候轮盘事件
    q('#btn-scout-explore')?.addEventListener('click', () => {
      const scout =
        this.engine.legions.find((l) => l.faction === 'player' && l.unitClass === 'scout' && l.soldiers > 0) ||
        this.engine.legions.find((l) => l.faction === 'player' && l.soldiers > 0);
      const targetCity = this.engine.cities.find((c) => c.faction !== 'player' && c.scoutedTimer <= 0) || this.engine.cities[1];
      if (scout && targetCity) {
        this.engine.selectedLegionId = scout.id;
        this.engine.issueMoveOrder(scout.id, targetCity.x - 12, targetCity.z + 10);
        this.engine.focusPosition(scout.x, scout.z);
        this.showToast(`斥候【${scout.name}】疾驰奔赴【${targetCity.name}】方向点亮迷雾并窥探虚实！`, 'gold');
      }
    });
    q('#btn-scout-decoy')?.addEventListener('click', () => this.engine.deployDecoyCampfires());
    q('#btn-scout-raid')?.addEventListener('click', () => {
      const scout =
        this.engine.legions.find((l) => l.faction === 'player' && l.unitClass === 'scout' && l.soldiers > 0) ||
        this.engine.legions.find((l) => l.faction === 'player' && l.soldiers > 0);
      const enemyCaravan = this.engine.caravans.find((c) => c.faction !== 'player' && c.alive);
      if (scout && enemyCaravan) {
        this.engine.selectedLegionId = scout.id;
        this.engine.issueMoveOrder(scout.id, enemyCaravan.x, enemyCaravan.z);
        this.showToast(`【${scout.name}】正高速包抄截击敌方商队！`, 'gold');
      }
    });
    q('#btn-scout-full')?.addEventListener('click', () => this.engine.applyScoutQuotaPercent(100, true));

    // 野外工程即点即成（箭塔 / 拒马 / 军帐）
    q('#btn-build-tower')?.addEventListener('click', () => this.engine.buildFieldStructure('watchtower'));
    q('#btn-build-barricade')?.addEventListener('click', () => this.engine.buildFieldStructure('barricade'));
    q('#btn-build-camp')?.addEventListener('click', () => this.engine.buildFieldStructure('camp'));

    // 五大弹窗入口
    this.hudRoot.querySelectorAll<HTMLButtonElement>('[data-open-modal]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.openModal as 'generals' | 'research' | 'diplomacy' | 'city' | 'reports';
        this.modals.open(this.modals.activeTab === tab ? null : tab);
      });
    });

    // 演武抽屉事件
    const syncDemoVis = () => {
      const expandBtn = q<HTMLElement>('#btn-demo-expand');
      const body = q<HTMLElement>('#demo-body');
      if (expandBtn) expandBtn.style.display = this.showDemoDrawer ? 'none' : 'inline-flex';
      if (body) body.style.display = this.showDemoDrawer ? 'flex' : 'none';
    };
    q('#btn-demo-expand')?.addEventListener('click', () => {
      this.showDemoDrawer = true;
      syncDemoVis();
    });
    q('#btn-demo-collapse')?.addEventListener('click', () => {
      this.showDemoDrawer = false;
      syncDemoVis();
    });
    q('#dm-ambush')?.addEventListener('click', () => this.engine.demoForestAmbush());
    q('#dm-winter')?.addEventListener('click', () => this.engine.setWeather('winter'));
    q('#dm-fog')?.addEventListener('click', () => this.engine.setWeather('fog'));
    q('#dm-rain')?.addEventListener('click', () => this.engine.setWeather('rain'));
    q('#dm-rebel')?.addEventListener('click', () => {
      const ok = this.engine.triggerRebellionEvent('gen_zhanghan');
      if (!ok) this.showToast('当前无可叛变将领，请先招降敌将或降低声望', 'info');
    });
    q('#dm-truce')?.addEventListener('click', () => {
      const daliang = this.engine.cities.find((c) => c.id === 'city_daliang');
      const leg = this.engine.legions.find((l) => l.faction === 'player' && l.soldiers > 0);
      if (daliang && leg) {
        daliang.shieldRemainingSec = 0;
        daliang.truceRemainingSec = Math.max(120, daliang.truceRemainingSec);
        this.engine.selectedLegionId = leg.id;
        this.engine.focusPosition(daliang.x, daliang.z, 58);
        this.engine.issueMoveOrder(leg.id, daliang.x, daliang.z, false);
      }
    });
    q('#dm-infinite')?.addEventListener('click', () => {
      const nextCx = this.engine.currentChunkX + 1;
      const targetX = nextCx * 240 + 14;
      const targetZ = this.engine.currentChunkZ * 240 - 10;
      this.engine.focusPosition(targetX, targetZ, 58);
      // 自动聚焦该边疆区块内生成的雄关城池，确保玩家所见即实景边塞山河与雄关！
      const frontier = this.engine.cities.find((c) => c.id === `city_chunk_${nextCx}_${this.engine.currentChunkZ}`);
      if (frontier) {
        this.engine.focusPosition(frontier.x, frontier.z, 54);
      }
      this.showToast(`斥候越境探明边疆新域：抵达【区块 [${nextCx},${this.engine.currentChunkZ}]】，可向四海八荒无限开疆！`, 'gold');
    });
    q('#dm-reveal-fog')?.addEventListener('click', () => {
      this.engine.debugRevealAllFog = !this.engine.debugRevealAllFog;
      const btn = q<HTMLElement>('#dm-reveal-fog');
      if (btn) btn.textContent = this.engine.debugRevealAllFog ? '恢复三层迷雾' : '调试：透视全图';
    });
  }

  public showToast(msg: string, tone: 'info' | 'gold' | 'danger' | 'virtue' = 'info'): void {
    const now = performance.now();
    const prev = this.lastToastAt.get(msg) ?? 0;
    if (now - prev < 4500) return;
    this.lastToastAt.set(msg, now);

    // 弹出战报通知时自动收起顶中新手横条，彻底杜绝通知与提示栏重叠！
    const gb = this.hudRoot.querySelector<HTMLElement>('#guide-banner');
    if (gb && gb.style.display !== 'none') gb.style.display = 'none';

    while (this.toastRoot.children.length >= 2) {
      this.toastRoot.firstElementChild?.remove();
    }

    const el = document.createElement('div');
    el.className = `toast-item ${tone}`;
    el.textContent = msg;
    this.toastRoot.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s ease';
      setTimeout(() => el.remove(), 260);
    }, 3600);
  }

  public update(): void {
    this.patchTopBar();
    this.patchLeftLegions();
    this.patchTacticalDeck();
    const expEl = this.hudRoot.querySelector('#mini-explored');
    if (expEl) {
      expEl.textContent = `探明 ${this.engine.fog.getExploredPercent()}% · 斥${this.engine.economy.scoutQuotaPercent}%`;
    }
    const chunkEl = this.hudRoot.querySelector('#mini-chunk-coord');
    if (chunkEl) {
      chunkEl.textContent = `无限区块 [${this.engine.currentChunkX},${this.engine.currentChunkZ}] · ${this.engine.loadedChunkCount}块`;
    }
    this.minimap?.render();
  }

  private setText(id: string, val: string): void {
    const el = this.hudRoot.querySelector(`#${id}`);
    if (el && el.textContent !== val) el.textContent = val;
  }

  private patchTopBar(): void {
    const r = this.engine.economy.resources;
    const rt = this.engine.economy.hourlyRates;
    this.setText('hud-perf', `${this.engine.fps} FPS · 兵俑 ${this.engine.totalRenderedSoldiers}`);
    this.setText('res-grain', String(Math.floor(r.grain)));
    this.setText('res-wood', String(Math.floor(r.wood)));
    this.setText('res-iron', String(Math.floor(r.iron)));
    this.setText('res-stone', String(Math.floor(r.stone)));

    const patchRate = (id: string, n: number) => {
      const el = this.hudRoot.querySelector(`#${id}`);
      if (!el) return;
      const txt = `${n >= 0 ? '+' : ''}${n}/h`;
      if (el.textContent !== txt) el.textContent = txt;
      el.classList.toggle('neg', n < 0);
    };
    patchRate('rate-grain', rt.grain);
    patchRate('rate-wood', rt.wood);
    patchRate('rate-iron', rt.iron);
    patchRate('rate-stone', rt.stone);

    const p = this.engine.prestige;
    this.setText('hud-prestige-val', String(p));
    const pLabel = this.hudRoot.querySelector<HTMLElement>('#hud-prestige-label');
    if (pLabel) pLabel.style.color = p >= 0 ? '#6ee0b4' : '#ff7b6b';
    const pin = this.hudRoot.querySelector<HTMLElement>('#hud-prestige-pin');
    if (pin) pin.style.left = `${((p + 100) / 200) * 100}%`;
    const notEl = this.hudRoot.querySelector<HTMLElement>('#hud-notorious');
    if (notEl) notEl.style.display = this.engine.notoriousRedName ? 'inline-block' : 'none';

    const truceCity = this.engine.cities.find((c) => c.faction !== 'player' && c.truceRemainingSec > 0);
    const truceBtn = this.hudRoot.querySelector<HTMLElement>('#hud-truce-jump');
    if (truceBtn) {
      if (truceCity) {
        truceBtn.style.display = 'inline-flex';
        this.setText('hud-truce-text', `${truceCity.name} ${Math.ceil(truceCity.truceRemainingSec)}s`);
      } else {
        truceBtn.style.display = 'none';
      }
    }

    if (this.lastWeatherKey !== this.engine.weather) {
      this.lastWeatherKey = this.engine.weather;
      const meta = WEATHER_META[this.engine.weather];
      const wIco = this.hudRoot.querySelector('#weather-ico');
      if (wIco) wIco.innerHTML = meta.ico;
      this.setText('weather-label', meta.label);
    }

    const qLabels = { cinematic: '电影', balanced: '均衡', performance: '极速' } as const;
    this.setText('quality-label', qLabels[this.engine.qualityTier]);
    this.setText('zoom-label', ZOOM_LABELS[this.engine.zoomTier]);
    this.setText('seed-label', `#${this.engine.terrain.seed}`);

    const muted = audioEngine.isMuted();
    if (this.lastAudioMuted !== muted) {
      this.lastAudioMuted = muted;
      const aBtn = this.hudRoot.querySelector('#btn-toggle-audio');
      if (aBtn) aBtn.innerHTML = muted ? ICONS.soundOff : ICONS.soundOn;
    }
  }

  /** 按 Legion ID 增量复用 DOM 卡片（永不打断点击态或滚动条） */
  private patchLeftLegions(): void {
    const list = this.hudRoot.querySelector<HTMLElement>('#legion-list');
    if (!list) return;
    const playerLegions = this.engine.legions.filter((l) => l.faction === 'player' && l.soldiers > 0);
    const aliveSet = new Set(playerLegions.map((l) => l.id));

    for (const [id, el] of this.legionCardMap) {
      if (!aliveSet.has(id)) {
        el.remove();
        this.legionCardMap.delete(id);
      }
    }

    for (const l of playerLegions) {
      let card = this.legionCardMap.get(l.id);
      if (!card) {
        card = this.createLegionCard(l);
        this.legionCardMap.set(l.id, card);
        list.appendChild(card);
      }
      this.updateLegionCard(card, l);
    }
  }

  private createLegionCard(l: Legion): HTMLElement {
    const gen = this.engine.generals.getById(l.commanderId);
    const portraitUrl = gen ? textureFactory.getGeneralPortraitDataURL(gen) : '';
    const card = document.createElement('div');
    card.className = 'imperial-panel commander-card';
    card.dataset.selectLegion = l.id;
    card.innerHTML = `
      <div class="portrait-frame">
        ${portraitUrl ? `<img src="${portraitUrl}" alt="${gen?.name ?? ''}" />` : ''}
      </div>
      <div class="commander-info">
        <div class="commander-top">
          <span class="commander-name" data-f="name"></span>
          <div style="display:flex;gap:3px">
            <span class="status-chip combat" data-f="biding" style="display:none">隐忍</span>
            <span class="status-chip" data-f="state">列阵</span>
          </div>
        </div>
        <div style="display:flex;justify-content:space-between;font-size:11px;color:#cfc0a3">
          <span data-f="meta"></span>
          <strong class="tabular" data-f="soldiers" style="color:var(--gold-light)"></strong>
        </div>
        <div class="silk-bars">
          <div class="silk-bar-wrap">
            <span data-f="grainTxt"></span>
            <div class="silk-track"><div class="silk-fill" data-f="grainBar"></div></div>
          </div>
          <div class="silk-bar-wrap">
            <span data-f="moraleTxt"></span>
            <div class="silk-track"><div class="silk-fill" data-f="moraleBar"></div></div>
          </div>
        </div>
      </div>
    `;
    card.addEventListener('click', () => {
      // 单击仅选中军团不强拉镜头（方便盯着敌城连续调度多路大军合围！）
      this.engine.selectedLegionId = l.id;
      audioEngine.playChime(523.25);
      this.update();
    });
    card.addEventListener('dblclick', () => {
      // 双击卡片快速飞镜定位至该军团
      const cur = this.engine.legions.find((x) => x.id === l.id);
      if (cur) this.engine.focusPosition(cur.x, cur.z);
    });
    return card;
  }

  private updateLegionCard(card: HTMLElement, l: Legion): void {
    card.classList.toggle('selected', l.id === this.engine.selectedLegionId);
    const gen = this.engine.generals.getById(l.commanderId);
    const grainPct = Math.round((l.grain / Math.max(1, l.maxGrain)) * 100);
    const moralePct = Math.round(l.morale);

    const setF = (f: string, txt: string) => {
      const el = card.querySelector(`[data-f="${f}"]`);
      if (el && el.textContent !== txt) el.textContent = txt;
    };
    setF('name', l.name);
    setF('meta', `${UNIT_CLASS_META[l.unitClass].name} · ${FORMATION_META[l.formation].name}`);
    setF('soldiers', String(l.soldiers));
    setF('grainTxt', `余粮 ${grainPct}%`);
    setF('moraleTxt', `士气 ${moralePct}`);

    const bidingEl = card.querySelector<HTMLElement>('[data-f="biding"]');
    if (bidingEl) bidingEl.style.display = gen?.loyaltyState === 'biding_rebel' ? 'inline-block' : 'none';

    const stateEl = card.querySelector<HTMLElement>('[data-f="state"]');
    if (stateEl) {
      let label = l.state === 'marching' ? '行军' : '列阵';
      let cls = 'status-chip';
      if (l.isDecoy) { label = '疑兵'; cls = 'status-chip warn'; }
      else if (l.state === 'combat' || l.state === 'sieging') { label = l.state === 'sieging' ? '攻城' : '交战'; cls = 'status-chip combat'; }
      else if (l.stealth) { label = '密林隐匿'; cls = 'status-chip stealth'; }
      else if (l.state === 'routing') { label = '溃逃'; cls = 'status-chip combat'; }
      if (stateEl.textContent !== label) stateEl.textContent = label;
      if (stateEl.className !== cls) stateEl.className = cls;
    }

    const gBar = card.querySelector<HTMLElement>('[data-f="grainBar"]');
    if (gBar) {
      gBar.style.width = `${grainPct}%`;
      gBar.style.background = grainPct < 20 ? '#ef5350' : '#e6ba60';
    }
    const mBar = card.querySelector<HTMLElement>('[data-f="moraleBar"]');
    if (mBar) {
      mBar.style.width = `${moralePct}%`;
      mBar.style.background = moralePct < 30 ? '#ef5350' : '#42b88d';
    }
  }

  private patchTacticalDeck(): void {
    const bar = this.hudRoot.querySelector<HTMLElement>('#tactical-bar');
    if (!bar) return;
    const sel = this.engine.legions.find((l) => l.id === this.engine.selectedLegionId && l.faction === 'player');
    if (!sel) {
      bar.style.display = 'none';
      return;
    }
    bar.style.display = 'flex';
    const cmd = this.engine.generals.getById(sel.commanderId);
    const strat = this.engine.generals.getById(sel.strategistId || sel.commanderId);
    const biome = this.engine.terrain.getBiomeAt(sel.x, sel.z);

    if (cmd && this.lastTacticalCommanderId !== cmd.id) {
      this.lastTacticalCommanderId = cmd.id;
      const img = bar.querySelector<HTMLImageElement>('#deck-portrait');
      if (img) {
        img.src = textureFactory.getGeneralPortraitDataURL(cmd);
        img.alt = cmd.name;
      }
    }
    this.setText('deck-name', sel.name);
    this.setText('deck-sub', `${this.engine.terrain.getBiomeLabel(biome)} · 视野 ${sel.visionLi}里`);

    bar.querySelectorAll<HTMLButtonElement>('[data-set-form]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.setForm === sel.formation);
    });

    const skillBtn = bar.querySelector<HTMLButtonElement>('#btn-strat-skill');
    if (skillBtn) {
      skillBtn.classList.toggle('cooldown', sel.skillCooldown > 0);
      const tip = `军师【${strat?.name ?? '主帅'}】· ${strat?.strategistDesc ?? ''}`;
      if (this.lastTacticalSkillName !== tip) {
        this.lastTacticalSkillName = tip;
        skillBtn.title = tip;
      }
      this.setText(
        'deck-skill-label',
        sel.skillCooldown > 0 ? `${Math.ceil(sel.skillCooldown)}s` : (strat?.strategistSkillName ?? '军师技').slice(0, 4)
      );
    }
  }
}
