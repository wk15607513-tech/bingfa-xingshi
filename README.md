# 兵法·兴师 (BingFa · XingShi) — 3A 秦汉立体即时沙盘战争策略手游

<p align="center">
  <img src="./public/icon.svg" width="108" alt="兵法·兴师 徽标" />
</p>

<p align="center">
  <strong>立体即时沙盘 RTS × 深度策略 SLG × 程序化无限山河 × 兵马俑模块化千人同屏</strong><br/>
  支持 <strong>Android 手机版 APK 直接安装</strong> · <strong>iOS/Android 免安装离线 PWA</strong> · <strong>PC 浏览器 60FPS 畅玩</strong>
</p>

---

## 📱 手机版下载与安装（GitHub Releases）

1. **Android 原生手机安装包（APK）**
   - 前往本仓库右侧 **[Releases 页面](../../releases)**，下载最新版本的 `BingFaXingShi-vX.X.X-Android-Mobile.apk`。
   - 已通过 GitHub Actions 自动执行 `zipalign` 与 V2/V3 发布签名，**全机型安卓手机下载后即可直接点击安装**（强制横屏全屏沉浸、硬件加速 WebGL 渲染、切后台自动守护恢复）。
2. **iOS / 免安装离线 PWA 版**
   - 直接用手机浏览器打开本仓库的 **GitHub Pages** 地址，点击浏览器菜单「添加到主屏幕」，即可离线全屏启动游玩。

---

## ⚔️ 核心游戏特色（对标《王于兴师》与《全面战争：三国》并深度创新）

| 模块 | 核心机制与 3A 实现 |
| :--- | :--- |
| **立体即时沙盘 & 物理射程圈** | 选中军团实时投射贴地 3D **真实物理射程光圈**（弓弩/投石车远程压制、近战接敌警戒，敌军踏入即赤红预警）；支持拖拽分兵多角度包抄、原地**驻守卡口**、**鸣金回城补粮**与 4 大阵形平滑变形（行军 4 纵列防穿模，接战自动展开战阵）。 |
| **兵马俑模块化千人同屏** | 单一素模 + 5 模块插槽 + 接地 AO 接触阴影盘 + 逐顶点骨骼权重 `aBone` 驱动 GPU Instancing & VAT 差异化兵种打斗动画（盾/矛/弓/骑/斥/名将各具独立动作），`< 10 Draw Calls` 稳定渲染千人会战。 |
| **无限程序化险要山河** | 四层生成管线（宏观板块 + 2,200 滴水文侵蚀 + 函谷险隘/赤壁古渡/伏龙密林/关中沃盆锚点 + 晴/雾/雨/严冬冰封天时）+ 类 Minecraft `3×3` 无限区块流式探索与边疆雄关自动生成。 |
| **三层战争迷雾 & 100% 斥候流派** | 未探索黑雾 / 已探索灰雾 / 实时视野亮区（单位：里）；斥候共享总编制，支持极端 **100% 全训斥候** 游击流（破隐伏兵、疑兵增灶、高速劫掠商队）。 |
| **阶梯资源 & 60%/20% 掠夺休战** | 粮草全局动态耗损（驻扎 `1.0×` / 行军 `1.5×` / 泥泞山地 `1.8×` / 激战 `2.5×`），初级石墙→高级包铁城防（石+铁），常规破城掠夺 `60%` vs 休战背约强攻限 `20%` 并付 `-40` 声望红名代价。 |
| **君臣博弈：德望、诈降与隐忍待叛** | 实时德望↔恶名系统、智谋对抗诈降判定、战败招降「归心值」状态机（`<30` 触发表面顺从、关键战役阵前倒戈）。 |
| **移动端 100× 流畅与稳定护盾** | `O(1)` 解析高度场射线步进（`0.005ms` 零卡顿）、Adaptive DPR 自动稳帧、**电影 / 均衡 / 极速** 三档画质一键热切换、零 GC 弹道材质复池、WebGL `webglcontextlost` 切后台自愈恢复、双指缩放与旋转 + 惯性平移 + 刘海屏安全区适配。 |

---

## 🛠️ 开发者构建与一键发布 GitHub 手机安装包

```bash
# 1. 安装依赖
npm install

# 2. 本地开发预览（电脑/手机局域网皆可直连）
npm run dev

# 3. 构建生产前端并同步 Capacitor Android 原生工程
npm run build
npx cap sync android
```

### 一键触发 GitHub 云端自动编译并发布 APK（无需本地安装 Android Studio！）
1. 将本仓库代码推送至您的 GitHub 仓库。
2. 在 GitHub 仓库页面进入 **Actions → Build & Publish Android APK Release → Run workflow**（或直接推送标签 `git tag v1.0.0 && git push origin v1.0.0`）。
3. 约 3 分钟后，GitHub Actions 会自动编译签名完成并发布 `BingFaXingShi-v1.0.0-Android-Mobile.apk` 到仓库的 **Releases** 页面，同时部署 GitHub Pages 手机试玩版！

---

## 📚 架构文档与开源致谢

- 详尽的 GitHub / YouTube 优化技术映射与审计报告见 [`docs/GITHUB_SKILLS_AND_AUDIT.md`](./docs/GITHUB_SKILLS_AND_AUDIT.md)
- TapTap & 移动端发行架构见 [`docs/TAPTAP_RELEASE_ARCHITECTURE.md`](./docs/TAPTAP_RELEASE_ARCHITECTURE.md)
