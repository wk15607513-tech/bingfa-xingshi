// ============================================================================
// 《兵法·兴师》入口引导模块
// ============================================================================

import './ui/styles.css';
import { GameEngine } from './engine/GameEngine';
import { HudController } from './ui/HudController';

const viewportRoot = document.getElementById('viewport-root')!;
const overlayCanvas = document.getElementById('tactical-overlay') as HTMLCanvasElement;
const hudRoot = document.getElementById('hud-root')!;
const modalRoot = document.getElementById('modal-root')!;
const toastRoot = document.getElementById('toast-root')!;

let hud: HudController | null = null;

const engine = new GameEngine(viewportRoot, overlayCanvas, {
  onStatePulse: () => {
    hud?.update();
  },
  onToast: (msg, tone) => {
    hud?.showToast(msg, tone);
  },
  onDecision: () => {
    hud?.modals.render();
  },
});

hud = new HudController(hudRoot, modalRoot, toastRoot, engine);

// 暴露调试句柄便于测试与扩展插件接入
(window as unknown as { __BINGFA_ENGINE__: GameEngine }).__BINGFA_ENGINE__ = engine;
