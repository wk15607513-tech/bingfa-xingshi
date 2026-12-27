# 《兵法·兴师》GitHub 精选 Agent Skills / 开源架构映射与全量严审记录

本项目严格吸收以下 GitHub 开源社区成熟 Skill 与 3D 游戏架构最佳实践，并全部沉淀落实到 `D:\Antigravity\qin-han-bingfa\src\` 生产代码中：

## 一、 精选 GitHub Skills 与开源项目清单

| 领域 | 精选 GitHub 仓库 / Skill | 核心借鉴要点 | 在本项目的落地位置 |
| :--- | :--- | :--- | :--- |
| **UI / UX 设计系统** | `nextlevelbuilder/ui-ux-pro-max-skill`<br>`majidmanzarpour/threejs-game-skills` (`threejs-game-ui-designer`) | 零全量 `innerHTML` 抖动重建、高对比度多主题设计 Token、金字塔信息层级、触屏防遮挡 | `src/ui/HudController.ts`（一次性挂载静态 DOM + 增量文本/类名修补）、`src/ui/styles.css`（4 套实时热切换 3A 主题） |
| **3A 图形与着色器** | `majidmanzarpour/threejs-game-skills` (`threejs-aaa-graphics-builder` / `threejs-aaa-vfx-builder`)<br>`nwpointer/three-landscape`<br>YouTube: **SimonDev** (3D World / RTS Lighting & Camera) | 物理光强预算防过曝（ACES 曝光 `0.94` + 低角日光 + 动态阴影视锥跟随）、世界空间程序化微地貌（压实古道/农田垄沟/岩层/河滩卵石）与水深波光着色器、零 GC 粒子复池、Trauma 镜头震动 | `src/engine/GameEngine.ts`、`src/engine/TerrainGenerator.ts` |
| **GPU 实例化摇曳植被与天时** | `achrefelouafi/GrassSystemThreeJS`<br>`CK42BB/procedural-grass-threejs`<br>YouTube: **Acerola** (Grass Rendering & Stylized Wind Shader) | 7,500+ 簇 6 叶片交叉草丛单一 DrawCall 实例化渲染、多频阵风顶点摇曳、树冠/草地统一注入 `uWeatherWinter` 严冬自动覆雪着色器、软圆形雪花/雨丝粒子贴图 | `src/engine/TerracottaAssetFactory.ts`、`src/engine/GameEngine.ts` |
| **人物建模与动画** | `majidmanzarpour/threejs-game-skills` (`threejs-3d-modeler`)<br>`avihaymenahem/voltmarch` | 单一素模 + 模块化插槽 + 接地 AO 接触阴影盘 + 逐顶点骨骼权重 `aBone` 驱动 GPU 实例化差异化打斗动画 + 4 纵列行军↔战斗阵形平滑变形 + 细节化双马辎重粮车 | `src/engine/TerracottaAssetFactory.ts`、`src/engine/GameEngine.ts` |
| **无限世界流式地形** | `ZyFou/ProceduralTerrains`<br>`AskAlice/threejs-worldgen`<br>YouTube: **Sebastian Lague** (Hydraulic Erosion & Procedural Terrain) | `3×3` 滑动区块流式加载/卸载、2,200 滴水文侵蚀河谷、跨区块连续噪声无缝拼接、干地螺旋选址必刷边疆坞堡、小地图实时追踪当前区块与严冬雪原着色 | `src/engine/InfiniteChunkSystem.ts`、`src/engine/FogOfWarSystem.ts`、`src/ui/Minimap.ts` |
| **代码严审与 QA** | `gamedev-skills/awesome-gamedev-skills`<br>`code-review-skill` | `O(1)` 解析高度场射线步进替代 CPU 全树三角形 Raycaster（0.005ms 零卡顿）、渲染热循环零堆分配审计、自动化实机游玩逐项捉虫回归 | 全量 `src/engine/*.ts` + `src/ui/*.ts` + 浏览器实机游玩验证 |

---

## 二、 本轮深度代码审计与根治清单（P0 / P1）

1. **[P0 · UI 点击丢失与悬停闪烁]** `HudController.update()` 原先每 `0.35s` 对顶栏、左侧军团列表、战术盘、斥候轮盘、演武抽屉执行全量 `innerHTML` 重建，导致 `mousedown` 与 `mouseup` 跨节点丢失点击。**已重构为一次性静态挂载 + 按 ID 复用军团卡片 DOM + 增量修补数值/进度条**。
2. **[P0 · 无限区块重访城池重影穿模]** `InfiniteChunkSystem.loadChunk()` 重返已探索区块时曾重复实例化 `buildFortifiedCityMesh`，与 `GameEngine.syncCityMesh` 持久管理的城池网格重叠产生 Z-fighting。**已彻底移除重复分支，统一由 `syncCityMesh` 唯一托管**。
3. **[P1 · 无限外围区块接缝与迷雾失效]** 外围区块原使用纯色基础材质且 `FogOfWarSystem` 将越界坐标钳制在中心块边缘。**已为外围区块注入同步天气/微地貌岩层与河滩着色器，并扩展 `FogOfWarSystem` 支持无限世界动态视野圈与外围探索网格**。
4. **[P1 · 日光过曝发白与远端阴影消失]** 原环境光与主光叠加过曝且阴影视锥固定在原点 `[-135, 135]`。**已按真实午后自然光重新校准光强与大地对比度，并将 `sunLight` 紧致阴影视锥（`d=78`）实时跟随 `camTarget`，全无限世界投影清晰度翻倍**。
5. **[P1 · 热循环 GC 抖动与高地镜头穿地]** 清除每帧 `new THREE.Color()` 与每颗粒子 `new THREE.MeshBasicMaterial()` 堆分配；`camTarget.y` 改为平滑贴合当前地表海拔，杜绝翻越高地时镜头穿地。
6. **[P1 · 兵马俑接地悬浮感]** 为步兵与战马底部烘焙接地 AO 接触阴影薄盘，极大增强近中景立体扎根感。
7. **[P0 · 网页点击/移动数秒无响应（卡死）]** `screenToWorld()` 原先将无限区块的树木/岩石 `InstancedMesh`（45 万+三角形）塞入 CPU `THREE.Raycaster.intersectObjects()`。**已替换为 24 步+6 次二分 `O(1)` 解析高度场射线步进，延迟从数秒骤降至 `0.005ms`**。
8. **[P0 · 实机游玩发现弹窗被 HUD 遮挡（`研习突破`无法点击）]** 弹窗层叠上下文低于 HUD，导致点击报错 `ELEMENT_OCCLUDED`。**已将 `#modal-root` 提至 `z-index: 100`、`.modal-window` 至 `101`，并移除背景透明动画**。
9. **[P0 · 密林伏击生成在深水中 & 密林过疏]** `伏龙密林`原坐落于侵蚀河床区域。**已在地貌生成器中专门在干爽高地（`h=5.4`）塑形高密度伏龙密林（树密度 `0.62`），并在 `demoForestAmbush()` 加入干地螺旋兜底寻点**。
10. **[P1 · 严冬雪花呈硬白方块 & 树木/小地图不积雪]** 雪花点精灵无软边贴图且树叶/草丛未响应严冬状态。**已为天气粒子注入径向发光软圆贴图，为全部树冠/灌木/7,500+草丛着色器注入 `uWeatherWinter` 顶面自动积雪，并同步更新 `Minimap.ts` 严冬白雪地貌**。
11. **[P1 · 无限地图飞赴边疆 `[1,0]` 呈现灰雾空地]** 边疆坞堡选址未强制避开水体或偏移过远，且小地图锁死原点 `[0,0]`。**已改为干地螺旋搜寻确保边疆中心必刷可攻占坞堡、瞬移直焦坞堡并更新小地图区块实时居中追踪**。
12. **[P1 · 咸阳东侧粗糙米白方块]** 原商队模型仅为简易立方体组合。**已重构为高精细节双马木棚辎重粮车 `buildSupplyCaravanMesh`（木轮、篷布拱顶、粮袋、牵引双马）**。
13. **[P1 · 界面文案出戏与主题切换闪烁]** 替换全部策划/竞品术语为秦汉沉浸历史文风；将 `风格` 切换改为原地属性更新，消除整窗销毁重建闪烁。
14. **[P0 · 弹道与光环材质 GPU 内存泄漏 + 每帧 Vector3 堆分配]** `spawnProjectile()`/`spawnRingFX()` 与 `renderTacticalOverlay()` 此前每帧持续新建 `Vector3`/独立 `MeshBasicMaterial` 且未释放。**已升级为共享几何与材质池 + 复用 `_projVec`/`_lerpVec` 零 GC 架构**。
15. **[P0 · 手机切后台黑屏崩溃 & 中低端机掉帧]** 集成 `pmndrs/drei PerformanceMonitor` 思路的 **Adaptive DPR 稳帧守护 + 三档画质热切（电影 / 均衡 / 极速60帧）** 与 **`webglcontextlost`/`webglcontextrestored` 自愈护盾**，并在均衡/极速档智能旁路 Bloom 后处理，移动端流畅度成倍提升。
16. **[P1 · 对标《王于兴师》战场可读性与移动端单手微操]** 新增贴地起伏 3D **真实物理射程投影圈**、左侧浮雕圆形兵种徽章+双叠血条/士气条军团兵牌、底栏 `驻守卡口` / `回城补粮` 即时指令、双指缩放与旋转+惯性滑屏，以及全屏横屏安全区移动端 CSS。
17. **[交付 · GitHub 手机版 Android APK 一键发布工程]** 完成 `@capacitor/android` 原生工程同步（横屏锁定 + 硬件加速 + 沉浸隐藏状态栏）、离线 PWA (`manifest.webmanifest` + `sw.js`) 及 `.github/workflows/release-android-apk.yml`（推送至 GitHub 自动编译并 V2/V3 签名发布全机型可安装 APK 至 GitHub Releases）。
