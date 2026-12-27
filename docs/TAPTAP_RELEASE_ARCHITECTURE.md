# 《兵法·兴师》TapTap 手游上线与商业化工程扩展架构

本原型已基于 **TypeScript + Three.js (WebGL2 Instancing + VAT Shader) + Vite + Capacitor Ready** 完成全部核心玩法闭环。为满足 **TapTap 商业化上线** 标准，以下为从本可玩原型平滑演进至正式公测版（Android APK / iOS IPA / 微信小游戏）的完整工程蓝图。

---

## 一、 客户端双路径上线方案

| 路径 | 适用阶段 | 打包与发布方式 | 关键性能指标 |
| :--- | :--- | :--- | :--- |
| **路径 A：Capacitor 混合封装（快速上架 TapTap 篝火测试 / 预约试玩）** | 0~2 个月内上线 TapTap 试玩 | `npm run build && npx cap sync android` → Android Studio 出包 AAB/APK，集成 `TapSDK-Android` | 同屏 1,500+ 实例化兵马俑 < 10 Draw Calls，中端骁龙 7+ 稳定 55-60 FPS，首包体积 < 25MB |
| **路径 B：Unity URP / Cocos Creator 3.8 商业化重构（正式公测大服）** | 公测商业化与万人同图赛季服 | 复用 `src/engine/` 下全部确定性数值公式、四层地形算法、流场寻路与归心状态机（零重写策划逻辑），仅替换渲染层为 Unity URP GPU Resident Drawer + Houdini/Blender 烘焙的真实纹理 VAT | 支持 5,000+ 兵马俑同屏、PBR 陶土/青铜法线置换贴图、体积云雾与真 3D 城墙物理破碎 |

---

## 二、 TapTap 上线合规与必接 SDK 清单

1. **TapSDK 接入**：
   - `TapLogin`（一键登录与游客转正）
   - `TapAntiAddiction`（国家新闻出版署实名认证与未成年人防沉迷时长控制）
   - `TapMoments` / `TapLeaderboard`（战报一键晒图至 TapTap 论坛，天然放大「密林伏击 / 隐忍倒戈 / 100%全斥流」话题裂变）
2. **商业化公平性（对标《王于兴师》口碑基线）**：
   - **零 VIP 属性特权、零直接售卖资源包**；抽卡仅产出名将与军师技，且提供明确保底与战败收编免费获取渠道。
   - **外观与赛季战令变现**：兵马俑模块化插槽天然支持外观变现（如「秦玄甲漆绘」「汉羽林鎏金披风」「将旗篆体特效」），彻底不破坏竞技平衡。

---

## 三、 多人联机与反作弊权威架构（防透视迷雾 / 防外挂改兵力）

1. **三层迷雾服务端裁剪（防透视外挂核心）**：
   - 客户端**严禁**接收未进入自身 `实时亮区` 的敌军坐标与密林伏兵数据包。
   - 服务端按 AOI（九宫格 + 动态视野半径）实时计算每位玩家的 `VisibleSet`，仅向客户端同步亮区内的敌军实体；离开亮区后立刻下发 `ENTITY_DESPAWN`，保留客户端静态灰雾地形缓存。
2. **战斗与流场帧同步 / 状态同步**：
   - 战斗公式（`CombatEngine.ts`）与归心状态机（`GeneralSystem.ts`）无任何 DOM/WebGL 依赖，可直接运行于 **Node.js / Go / Rust 权威战局服**，通过 WebSocket/KCP 每 100ms 广播军团位置、阵形、士气与余粮增量。
3. **休战与掠夺防刷机制**：
   - `60% 常规掠夺` 与 `20% 破约掠夺 + 战后绝对保护盾` 全部在服务端事务中原子结算，彻底杜绝“小号互刷资源”与“深夜一夜清零”。

---

## 四、 兵马俑模块化 3D 美术升级管线（Blender / Houdini → GLB + VAT）

本原型中的 `src/engine/TerracottaAssetFactory.ts` 已严格确立 **1 Base Mesh + 5 Modular Slots** 架构。商业化美术升级时只需按槽位替换 `.glb` 资产即可：

- `base_terracotta_rig.glb`（通用骨架 + 60 帧循环动画烘焙至 256×256 RGBA16F VAT 纹理：待机 / 行军 / 挥戈 / 拉弩 / 溃逃 / 伏地）
- `slot_headgear/`（偏髻、介帻、铁兜鍪、鹖冠、斥候青笠）
- `slot_chest/`（陶片札甲、鱼鳞青铜甲、轻便战袍）
- `slot_shoulder/`（披膊甲、兽首吞肩）
- `slot_weapon/`（青铜戈、长矛、环首刀+玄盾、秦弩、战马长槊）
- `slot_cloak/`（物理顶点权重披风，受全局风场 uniform 驱动）
