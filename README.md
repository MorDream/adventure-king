# 冒险王：像素远征

一个致敬经典《冒险王》的**单文件 HTML5 横版动作 ARPG**：纯 Canvas 2D + 原生 JavaScript，无任何第三方库、无构建依赖，双击 `index.html` 就能玩。

- 🎮 **在线试玩（GitHub Pages）**：<https://mordream.github.io/adventure-king/>
- 📦 **单文件**：全部代码、精灵图集（base64）、音效合成都在 `index.html` 里（约 1.75 MB）
- 🧙 **十职业 · 全角色可选**：图集里的 10 个角色全部可玩，每个都有独立的普攻、两个专属技能与成长曲线
- 🗺️ **七张地图 + 28 种怪物与首领**：青草平原 → 幽暗森林 → 腐朽矿洞 → 魔王城堡 → 熔岩裂谷 → 冰封雪原 → 剧毒沼泽（21 种小怪 + 7 个 Boss，部分小怪驻守在悬浮平台上）
- 📈 **完整成长循环**：打怪掉经验球升级，实时显示**攻击力 / 战斗力 / 生命**，5 档品质装备掉落与自动分解，金币，药水
- 💾 **自动存档**：`localStorage` 本地保存职业、等级、经验、金币、装备、已通关地图

![标题界面](docs/screenshots/01-title.jpg)

| 选择职业（10 位英雄） | 青草平原 · 实战 |
| --- | --- |
| ![选择职业](docs/screenshots/02-select.jpg) | ![实战](docs/screenshots/03-plains-fight.jpg) |
| **死灵术士 · 腐蚀领域** | **死神 · 灵魂收割** |
| ![腐蚀领域](docs/screenshots/09-necro-field.jpg) | ![灵魂收割](docs/screenshots/10-reaper-harvest.jpg) |
| **幽暗森林 · 山贼头目** | **腐朽矿洞 · 亡灵领主** |
| ![Boss 森林](docs/screenshots/04-boss-forest.jpg) | ![Boss 矿洞](docs/screenshots/05-boss-mine.jpg) |
| **魔王城堡 · 堕落天使王** | **熔岩裂谷 · 烈焰蝠与炎术士** |
| ![Boss 城堡](docs/screenshots/06-boss-castle.jpg) | ![熔岩裂谷](docs/screenshots/11-lava-rift.jpg) |
| **冰封雪原 · 雪狼与冰霜术士** | **剧毒沼泽 · 毒菇与腐毒祭司** |
| ![冰封雪原](docs/screenshots/12-ice-tundra.jpg) | ![剧毒沼泽](docs/screenshots/13-toxic-mire.jpg) |
| **熔岩巨兽 · 火山深处的暴君** | **霜之女王 · 永冻荒原的主宰** |
| ![Boss 熔岩](docs/screenshots/14-boss-lava.jpg) | ![Boss 冰雪](docs/screenshots/15-boss-ice.jpg) |
| **毒菇王 · 瘴气沼泽的腐化之源** | **七张地图 · 暂停切换** |
| ![Boss 毒沼](docs/screenshots/16-boss-toxic.jpg) | ![地图切换](docs/screenshots/17-map-select.jpg) |
| **通关结算（击败毒菇王）** | **制作名单与素材许可** |
| ![通关](docs/screenshots/07-victory.jpg) | ![制作名单](docs/screenshots/08-credits.jpg) |

---

## 玩法与键位

| 按键 | 作用 |
| --- | --- |
| `A` / `D`（或 `←` `→`） | 左右移动（空中可微调） |
| `W` / `空格` / `↑` | 跳跃，可跳上悬浮平台（含土狼时间、跳跃缓冲手感优化） |
| `J` | 普通攻击：近战职业为前方扇形斩击，远程职业发射追踪弹，可按住连击 |
| `K` | 主技能：每位英雄专属（见下表） |
| `L` | 职业技能：每位英雄专属（见下表） |
| `Shift` | 闪避冲刺，带短暂无敌帧 |
| `H` | 喝药水回复 40% 生命（有冷却，脱战也能用） |
| `E` | 站在右侧传送阵上时进入下一张地图 / 通关后查看结算 |
| `Esc` / `P` | 暂停：继续、切换已解锁地图、保存并返回标题 |
| 标题界面 | `Enter/空格` 继续或开始，`H` 玩法说明，`C` 制作名单 |
| 选择职业界面 | 点击卡片看详情，再点一次或按「以该职业开始冒险」出发；数字键 `1-9` / `0` 快速选择，`Enter` 开始，`Esc` 返回标题 |

**核心规则**

- 击败每张地图的首领后，右侧**传送阵**解封，通往下一张地图；地图的解锁进度会跟随存档。
- 每张地图走到最右侧首领区域会触发**竞技场锁定**与 Boss 血条，Boss 半血进入狂暴阶段（攻速更快，部分 Boss 会冲锋、扇形弹幕）。
- 击杀怪物掉落经验球、金币、回血球与装备；拾取装备时会**自动装备更强的部位，较弱的那件自动分解为金币**。
- 倒下后可以在当前地图入口**满血复活**，等级、金币与装备都不会丢失。
- 部分小怪驻守在**悬浮平台**上（多为远程术士），会站在平台边缘用弹幕攻击下方玩家，但不会离开自己的平台；可以跳上去击杀，也可以在地面用远程手段清理。平台怪死亡后会在原地重生。
- 击败毒菇王（第 7 张地图的首领）后进入**通关结算**界面，可继续"自由刷怪"或返回标题。旧版 4 图存档会自动补齐后续地图进度，可无缝继续游玩。

## 十职业一览

选择界面左侧按 `1-9` / `0` 顺序排列（与下表一致）：

| # | 英雄 | 职业 | 定位 | 普攻 `J` | 主技能 `K` | 职业技能 `L` |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 见习骑士 | 战士 | 近战 · 攻守均衡（推荐新手） | 前方扇形斩击 | **旋风斩**：四周范围斩击（×1.55，CD 4.5s） | **英勇冲锋**：突进撞击并无敌（×1.9，CD 6s） |
| 2 | 秘术师 | 法师 | 远程 · 范围爆发 | 追踪法球 | **烈焰新星**：以自身为中心引爆烈焰（×2.0，CD 5s） | **治愈之泉**：立即回复 35% 生命（CD 11s） |
| 3 | 暗影游侠 | 猎人 | 远程 · 高暴击 · 高机动 | 快速飞刀 | **千刃风暴**：扇形掷出 5 把飞刃（各 ×0.85，CD 4.5s） | **影袭**：瞬步突进斩击并无敌（×1.7，CD 5s） |
| 4 | 死灵术士 | 术士 | 远程 · 持续伤害 · 吸血 | 幽冥弹 | **腐蚀领域**：在前方布下持续 4.2s 的伤害领域（每跳 ×0.42，CD 7.5s） | **灵魂汲取**：吸取周围敌人生命，回复伤害的 35%（×1.55，CD 8s） |
| 5 | 狂战士 | 蛮族 | 近战 · 高生命 · 吸血 | 重斧挥砍 | **嗜血旋风**：旋转劈砍并回复造成伤害的 22%（×1.65，CD 6s） | **战争咆哮**：回复 20% 生命，6 秒内攻击 +35%、移速 +20%（CD 12s） |
| 6 | 重装守卫 | 盾卫 | 近战 · 最高防御 · 稳 | 重锤挥砸 | **大地震击**：震伤周围所有敌人（×1.35，范围 158，CD 6.5s） | **钢铁壁垒**：回复 22% 生命并无敌 1.6 秒（CD 12s） |
| 7 | 果冻勇士 | 异种 | 近战 / 中程 · 均衡 · 弹性 | 弹撞 | **黏液飞溅**：前方喷出 4 团黏液（各 ×0.8，CD 4s） | **咕噜再生**：回复 35% 生命并无敌 1 秒（CD 10s） |
| 8 | 哥布林盗贼 | 斥候 | 近战 · 极速 · 超高暴击（自带 20% 暴击） | 极速短匕 | **毒雾弹**：在前方留下持续 3.2s 的毒雾（每跳 ×0.38，CD 6s） | **暗影步**：急速突进背刺并无敌（×2.0，CD 5s） |
| 9 | 炽天使 | 圣职 | 远程 · 高攻击 · 圣光庇护 | 圣光弹 | **审判光轮**：召唤光轮审判周围敌人（×1.9，范围 158，CD 5.5s） | **圣光庇护**：回复 30% 生命并无敌 1.3 秒（CD 11s） |
| 0 | 死神 | 收割者 | 近战 · 最高攻击 · 边打边回 | 巨镰重斩 | **灵魂收割**：收割四周灵魂并回复伤害的 30%（×1.75，范围 160，CD 7s） | **冥河之矢**：前方射出 3 支箭矢（各 ×0.95，CD 5.5s） |

初始属性（生命 / 攻击 / 防御 / 暴击 / 移速 / 普攻间隔）：

| 英雄 | 生命 | 攻击 | 防御 | 暴击 | 移速 | 普攻间隔 |
| --- | --- | --- | --- | --- | --- | --- |
| 见习骑士 | 150 | 15 | 7 | 5% | 4.35 | 0.50s |
| 秘术师 | 100 | 19 | 3 | 8% | 4.50 | 0.60s |
| 暗影游侠 | 100 | 20 | 3 | 16% | 5.10 | 0.38s |
| 死灵术士 | 105 | 19 | 4 | 7% | 4.30 | 0.62s |
| 狂战士 | 170 | 18 | 6 | 7% | 4.30 | 0.52s |
| 重装守卫 | 195 | 15 | 12 | 3% | 3.90 | 0.68s |
| 果冻勇士 | 135 | 16 | 5 | 5% | 4.70 | 0.46s |
| 哥布林盗贼 | 95 | 15 | 3 | 20% | 5.40 | 0.34s |
| 炽天使 | 112 | 20 | 4.5 | 8% | 4.40 | 0.58s |
| 死神 | 125 | 23 | 5 | 10% | 4.40 | 0.64s |

**战斗力** 是综合评价值：`攻击力×3 + 最大生命×0.35 + 防御×2 + 暴击率×100×1.2 + 等级×6`。升级或换上更好的装备都会让它上涨。武器掉落名称与各职业匹配（如游侠的飞刀、守卫的战锤、死神的镰刀，各 4 档）。

## 地图、怪物与装备

| 地图 | 推荐等级 | 宽度 | 小怪（含平台驻守） | 首领（Boss） |
| --- | --- | --- | --- | --- |
| 1. 青草平原 | 1–3 | 4200 | 史莱姆（跳跳怪）、哥布林（近战）；平台：哥布林 | 哥布林首领「平原一霸」Lv.4 |
| 2. 幽暗森林 | 4–6 | 4700 | 森林山贼、暗林哥布林；平台：暗林哥布林 | 山贼头目「森林掠夺者」Lv.7（会冲锋、半血狂暴） |
| 3. 腐朽矿洞 | 7–10 | 5200 | 幽冥术士（远程弹幕）、兽人战士；平台：幽冥术士（远程） | 亡灵领主「矿洞深处的亡者」Lv.10（三向扇形弹幕） |
| 4. 魔王城堡 | 11–15 | 5100 | 堕落祭司（远程）、魔王亲卫、食人魔（精英）；平台：堕落祭司（远程） | 堕落天使王「深渊的统治者」Lv.15（冲锋 + 五向弹幕） |
| 5. 熔岩裂谷 | 16–19 | 5600 | 烈焰蝠（弹跳扑击）、熔岩史莱姆（跳跳怪）、黑曜石骑士（近战）、炎术士（双向火球）；平台：炎术士、烈焰蝠 | 熔岩巨兽「火山深处的暴君」Lv.20（冲锋 + 半血狂暴） |
| 6. 冰封雪原 | 20–24 | 5800 | 冰原雪狼（高速近战）、霜冻哥布林、寒冰史莱姆（跳跳怪）、冰霜术士（双向冰弹）；平台：冰霜术士、霜冻哥布林 | 霜之女王「永冻荒原的主宰」Lv.25（冲锋 + 五向冰弹） |
| 7. 剧毒沼泽 | 25–29 | 6000 | 毒菇妖（远程毒弹）、剧毒史莱姆（跳跳怪）、沼泽潜行者（近战）、腐毒祭司（三向毒弹）；平台：毒菇妖、腐毒祭司 | 毒菇王「瘴气沼泽的腐化之源」Lv.30（五向毒弹 + 半血狂暴） |

- 前三张新地图各带一套独立主题背景（实时绘制）：熔岩裂谷的火山口与熔岩瀑布、冰封雪原的极光与雪山、剧毒沼泽的瘴气与毒菇枯树；地面与悬浮平台也有对应主题材质。
- 装备分 5 档品质：普通 / 精良 / 稀有 / 史诗 / 传说（武器、护甲两个部位，词条随品质与等级成长）。
- 怪物 AI：巡逻 → 仇恨追击 → 攻击前摇 → 受击硬直 → 死亡；远程怪会保持距离放弹幕，跳跳怪会跳跃接近，平台怪被限制在所在平台的范围内（`boundL/boundR`）。Boss 与精英怪配有专属血条或名牌。
- 怪物图鉴（换色衍生）：同一副原始精灵通过运行时调色得到不同主题的敌人——烈焰蝠/熔岩史莱姆/黑曜石骑士/炎术士/熔岩巨兽（熔岩系）、冰原雪狼/霜冻哥布林/寒冰史莱姆/冰霜术士/霜之女王（冰雪系）、毒菇妖/剧毒史莱姆/沼泽潜行者/腐毒祭司/毒菇王（毒沼系）。

## 素材来源与许可

所有角色与怪物美术均来自 **OpenGameArt** 上的 Q 版系列素材（作者 Segel 与 CraftPix.net 2D Game Assets），本项目仅做了**缩放、换色与拼图**处理（图集见 `assets/`）：

| 用途 | 原始素材（OpenGameArt） | 作者 | 许可 |
| --- | --- | --- | --- |
| 见习骑士（战士） | [2D Knight Chibi](https://opengameart.org/content/2d-knight-chibi) | Segel | CC-BY 3.0 / OGA-BY 3.0（任选） |
| 哥布林（哥布林首领 / 暗林哥布林 / 魔王亲卫换色；哥布林盗贼） | [2D Goblin Chibi](https://opengameart.org/content/2d-goblin-chibi) | Segel | CC-BY 3.0 / OGA-BY 3.0（任选） |
| 山贼（山贼头目换色；暗影游侠） | [2D Enemy Guy Character](https://opengameart.org/content/2d-enemy-guy-character) | Segel | CC-BY 3.0 / OGA-BY 3.0（任选） |
| 史莱姆（史莱姆小怪；果冻勇士；换色：熔岩 / 寒冰 / 剧毒史莱姆） | [Adventurer and Slime game Sprites](https://opengameart.org/content/adventurer-and-slime-game-sprites) | Segel | CC0 |
| 蝙蝠（烈焰蝠） | [2D Monster Bat Enemy](https://opengameart.org/content/2d-monster-bat-enemy) | Segel | CC-BY 3.0 / OGA-BY 3.0（任选） |
| 冰原狼（冰原雪狼，染冰蓝） | [Wolf Game Character](https://opengameart.org/content/wolf-game-character) | Segel | CC0 |
| 蘑菇怪（毒菇妖 / 毒菇王换色） | [Little Monster Mushroom](https://opengameart.org/content/little-monster-mushroom) | Segel | CC0 |
| 秘术师 / 堕落天使王 / 炽天使（Fallen Angel 2 & 3） | [Fallen Angel Chibi Sprites](https://opengameart.org/content/fallen-angel-chibi-sprites) | CraftPix.net 2D Game Assets | OGA-BY 3.0 |
| 幽冥术士 / 亡灵领主 / 堕落祭司 / 死灵术士 / 死神（Reaper Man 2 & 3） | [Reaper Man Chibi Sprites](https://opengameart.org/content/reaper-man-chibi-sprites) | CraftPix.net 2D Game Assets | OGA-BY 3.0 |
| 兽人战士 / 食人魔 / 狂战士 / 重装守卫 | [Orc, Ogre and Goblin Chibi Sprites](https://opengameart.org/content/orc-ogre-and-goblin-chibi-sprites) | CraftPix.net 2D Game Assets | OGA-BY 3.0 |

- 作者主页：<https://opengameart.org/users/segel> · <https://opengameart.org/users/craftpixnet>
- 七张地图的背景、地形、粒子、技能特效与全部 UI 均由代码实时绘制，未使用额外外部素材。
- 音效由 Web Audio API 实时合成，无音频文件。
- 游戏内「制作名单」界面同样列出了上述署名与许可。

## 项目结构

```
index.html              # 交付物：构建出的单文件游戏（约 1.75 MB，含 base64 图集）
src/shell.html          # 页面骨架：舞台布局、HUD、各覆盖层界面（标题/选角/暂停/结算/说明/名单）与 CSS
src/game.js             # 游戏逻辑：数据表（10 职业/28 种怪物/7 张地图）、战斗与成长、怪物 AI、渲染、输入、音效、存档
assets/sprites/*.png    # 13 张精灵图集（行=动画 idle/run/attack/hurt/die/jump，列=帧；其余同系怪物在运行时换色生成）
assets/atlas.json       # 图集元数据 + base64 内嵌图
tools/build.py          # 把 shell.html + game.js + atlas.json 拼成 index.html
tools/build_assets.py   # 从原始帧序列生成精灵图集与 atlas.json（量化压缩）
tools/fetch_assets.py   # 从 OpenGameArt 的远程 ZIP 中按需提取所需帧（HTTP Range）
tools/remote_zip.py     # 远程 ZIP 读取/按需解压工具
tools/cdp.py            # 无头 Chrome + CDP 驱动（自动化测试与截图）
docs/screenshots/       # README 截图
```

## 构建与运行

```bash
# 1) 直接玩：双击 index.html（或起一个静态服务器）
python -m http.server 8000      # 然后打开 http://localhost:8000/

# 2) 修改 src/ 后重新打包单文件
python tools/build.py           # 生成 index.html
AK_DEV=1 python tools/build.py  # 额外生成 _tmp/dev.html（去掉 base64 图，调试用）

# 3) （可选）重新生成图集：先抓原始帧再打包
python tools/fetch_assets.py _tmp/dl/x     # 从 OpenGameArt 远程 ZIP 提取 270 帧（约 4 MB）
python tools/build_assets.py               # 输出 assets/sprites/*.png 与 assets/atlas.json
```

依赖：Python 3（构建仅用标准库；`build_assets.py` 需要 Pillow；自动化测试需要 `websocket-client` 与本机 Chrome/Edge）。

## 技术说明

- **渲染**：逻辑画布 960×540，按窗口等比缩放；HUD 与菜单是 DOM 覆盖层（`font-size` 跟随舞台宽度缩放，任何窗口尺寸下版式一致）。
- **精灵图**：统一脚底锚点 `(ax, ay)` 与目标高度 `h`，`blitSprite(name, anim, frame, x, y, face, h)` 一行绘制任意角色动画；换色变体在加载时用 Canvas `getImageData` 调色生成（`makeVariant(base, name, mul, add, [srcR, srcG, srcB])`，可选通道重排，如把蓝色史莱姆换成橙色熔岩史莱姆），不额外增加体积。
- **地图**：`MAPS` 数据表定义每张地图的宽度、主题、地面/平台刷怪池（`pools` / `platPools`）、平台怪概率（`platMob`）与 Boss；`buildWorld()` 按种子随机生成平台、装饰与刷怪点，平台刷怪点绑定所在平台（`plat`），怪物 AI 通过 `m.gy`（站立高度）与 `clampMobX()` 限制在平台范围内。新增地图只需追加一条 `MAPS` 配置与对应主题的绘制函数，存档与界面会按 `MAPS.length` 自动适配。
- **技能引擎**：`CLASSES` 中每个技能只声明 `kind` 与数值，由统一的施放/命中逻辑分发：`whirl`/`nova`（环形爆发）、`drain`（环形吸血）、`charge`（无敌突进）、`fan`（扇形弹幕）、`field`（持续伤害领域）、`heal`（治疗 + 可选无敌/增益）。新增职业只需在 `CLASSES` 与 `CLASS_ORDER` 中加一条配置。
- **手感**：可变跳跃高度、土狼时间、跳跃缓冲、冲刺无敌帧、受击无敌、暴击、命中停顿（hitstop）、屏幕震动、粒子/飘字/光环、增益光环与领域特效。
- **存档**：`localStorage` 键 `ak_adventure_save_v1`，每 5 秒及关键节点（暂停、死亡、通关、击败 Boss、返回标题）自动保存；旧存档（战士/法师）直接兼容。
- **可测性**：内置 `window.__AK__` 调试钩子（`start/select/clsList/warp/warpX/god/state/level/equip/dmg/skill/killMobs/hurtBoss/exp/mapInfo/mobList`），配合 `tools/cdp.py` 可在无头浏览器中跑完整流程并截图。

## 已知限制

- 仅支持键盘操作（未做触屏虚拟摇杆）。
- 地图怪物按固定刷怪点生成，读档后地图会重置为初始怪物（等级、装备、金币、通关进度会保留）。
- 音效由 Web Audio 实时合成，首次点击/按键后才会出声（浏览器自动播放策略）。
