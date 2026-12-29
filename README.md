# 冒险王：像素远征

一个致敬经典《冒险王》的**单文件 HTML5 横版动作 ARPG**：纯 Canvas 2D + 原生 JavaScript，无任何第三方库、无构建依赖，双击 `index.html` 就能玩。

- 🎮 **在线试玩（GitHub Pages）**：<https://mordream.github.io/adventure-king/>
- 📦 **单文件**：全部代码、精灵图集（base64）、音效合成都在 `index.html` 里（约 1.4 MB）
- 🧙 **双职业**：见习骑士（战士）/ 秘术师（法师），各自独立的技能组与成长曲线
- 🗺️ **四张地图 + 12 种怪物 + 4 个 Boss**：青草平原 → 幽暗森林 → 腐朽矿洞 → 魔王城堡
- 📈 **完整成长循环**：打怪掉经验球升级，实时显示**攻击力 / 战斗力 / 生命**，5 档品质装备掉落与自动分解，金币，药水
- 💾 **自动存档**：`localStorage` 本地保存等级、经验、金币、装备、已通关地图

![标题界面](docs/screenshots/01-title.jpg)

| 选择职业 | 青草平原 · 实战 |
| --- | --- |
| ![选择职业](docs/screenshots/02-select.jpg) | ![实战](docs/screenshots/03-plains-fight.jpg) |
| **幽暗森林 · 山贼头目** | **腐朽矿洞 · 亡灵领主** |
| ![Boss 森林](docs/screenshots/04-boss-forest.jpg) | ![Boss 矿洞](docs/screenshots/05-boss-mine.jpg) |
| **魔王城堡 · 堕落天使王** | **通关结算** |
| ![Boss 城堡](docs/screenshots/06-boss-castle.jpg) | ![通关](docs/screenshots/07-victory.jpg) |

---

## 玩法与键位

| 按键 | 作用 |
| --- | --- |
| `A` / `D`（或 `←` `→`） | 左右移动（空中可微调） |
| `W` / `空格` / `↑` | 跳跃，可跳上悬浮平台（含土狼时间 jump buffer 手感优化） |
| `J` | 普通攻击（战士近战挥砍 / 法师远程追踪法球），可按住连击 |
| `K` | 主技能：旋风斩（战士）/ 烈焰新星（法师） |
| `L` | 职业技能：英勇冲锋（战士）/ 治愈之泉（法师） |
| `Shift` | 闪避冲刺，带短暂无敌帧 |
| `H` | 喝药水回复 40% 生命（有冷却，脱战也能用） |
| `E` | 站在右侧传送阵上时进入下一张地图 / 通关后查看结算 |
| `Esc` / `P` | 暂停：继续、切换已解锁地图、保存并返回标题 |
| 标题界面 | `Enter/空格` 继续或开始，`H` 玩法说明，`C` 制作名单；选择职业界面 `1` 战士 / `2` 法师 / `Esc` 返回 |

**核心规则**

- 击败每张地图的首领后，右侧**传送阵**解封，通往下一张地图；地图的解锁进度会跟随存档。
- 每张地图走到最右侧首领区域会触发**竞技场锁定**与 Boss 血条，Boss 半血进入狂暴阶段（攻速更快，部分 Boss 会冲锋、扇形弹幕）。
- 击杀怪物掉落经验球、金币、回血球与装备；拾取装备时会**自动装备更强的部位，较弱的那件自动分解为金币**。
- 倒下后可以在当前地图入口**满血复活**，等级、金币与装备都不会丢失。
- 通关魔王城堡后进入结算界面，可继续"自由刷怪"或返回标题。

## 职业

| | 见习骑士（战士） | 秘术师（法师） |
| --- | --- | --- |
| 定位 | 近战 · 高生命 · 高防御 | 远程 · 高攻击 · 范围爆发 |
| 初始生命 / 攻击 / 防御 | 150 / 15 / 7 | 100 / 19 / 3 |
| 普攻 `J` | 前方扇形挥砍 | 向前方发射追踪法球 |
| 技能 `K` | **旋风斩**：四周范围斩击（冷却 4.5s，伤害 ×1.55） | **烈焰新星**：以自身为中心引爆烈焰（冷却 5s，伤害 ×2.0） |
| 技能 `L` | **英勇冲锋**：突进撞击并短暂无敌（冷却 6s，伤害 ×1.9） | **治愈之泉**：立即回复 35% 生命（冷却 11s） |

**战斗力** 是综合评价值：`攻击力×3 + 最大生命×0.35 + 防御×2 + 暴击率×100×1.2 + 等级×6`。升级或换上更好的装备都会让它上涨。

## 地图、怪物与装备

| 地图 | 推荐等级 | 小怪 | 首领（Boss） |
| --- | --- | --- | --- |
| 1. 青草平原 | 1–3 | 史莱姆（跳跳怪）、哥布林（近战） | 哥布林首领「平原一霸」Lv.4 |
| 2. 幽暗森林 | 4–6 | 森林山贼、暗林哥布林 | 山贼头目「森林掠夺者」Lv.7（会冲锋、半血狂暴） |
| 3. 腐朽矿洞 | 7–10 | 幽冥术士（远程弹幕）、兽人战士 | 亡灵领主「矿洞深处的亡者」Lv.10（三向扇形弹幕） |
| 4. 魔王城堡 | 11–15 | 堕落祭司（远程）、魔王亲卫、食人魔（精英） | 堕落天使王「深渊的统治者」Lv.15（冲锋 + 五向弹幕） |

- 装备分 5 档品质：普通 / 精良 / 稀有 / 史诗 / 传说（武器、护甲两个部位，词条随品质与等级成长）。
- 怪物 AI：巡逻 → 仇恨追击 → 攻击前摇 → 受击硬直 → 死亡；远程怪会保持距离放弹幕，跳跳怪会跳跃接近。Boss 与精英怪配有专属血条或名牌。

## 素材来源与许可

所有角色与怪物美术均来自 **OpenGameArt** 上的 Q 版系列素材（作者 Segel 与 CraftPix.net 2D Game Assets），本项目仅做了**缩放、换色与拼图**处理（图集见 `assets/`）：

| 用途 | 原始素材（OpenGameArt） | 作者 | 许可 |
| --- | --- | --- | --- |
| 见习骑士 | [2D Knight Chibi](https://opengameart.org/content/2d-knight-chibi) | Segel | CC-BY 3.0 / OGA-BY 3.0（任选） |
| 哥布林（含首领 / 暗林 / 亲卫换色） | [2D Goblin Chibi](https://opengameart.org/content/2d-goblin-chibi) | Segel | CC-BY 3.0 / OGA-BY 3.0（任选） |
| 山贼（含头目换色） | [2D Enemy Guy Character](https://opengameart.org/content/2d-enemy-guy-character) | Segel | CC-BY 3.0 / OGA-BY 3.0（任选） |
| 史莱姆 | [Adventurer and Slime game Sprites](https://opengameart.org/content/adventurer-and-slime-game-sprites) | Segel | CC0 |
| 秘术师 / 堕落天使王 | [Fallen Angel Chibi Sprites](https://opengameart.org/content/fallen-angel-chibi-sprites) | CraftPix.net 2D Game Assets | OGA-BY 3.0 |
| 幽冥术士 / 亡灵领主 / 堕落祭司 | [Reaper Man Chibi Sprites](https://opengameart.org/content/reaper-man-chibi-sprites) | CraftPix.net 2D Game Assets | OGA-BY 3.0 |
| 兽人战士 / 食人魔 | [Orc, Ogre and Goblin Chibi Sprites](https://opengameart.org/content/orc-ogre-and-goblin-chibi-sprites) | CraftPix.net 2D Game Assets | OGA-BY 3.0 |

- 作者主页：<https://opengameart.org/users/segel> · <https://opengameart.org/users/craftpixnet>
- 四张地图的背景、地形、粒子、技能特效与全部 UI 均由代码实时绘制，未使用额外外部素材。
- 音效由 Web Audio API 实时合成，无音频文件。
- 游戏内「制作名单」界面同样列出了上述署名与许可。

## 项目结构

```
index.html              # 交付物：构建出的单文件游戏（约 1.4 MB，含 base64 图集）
src/shell.html          # 页面骨架：舞台布局、HUD、各覆盖层界面（标题/选角/暂停/结算/说明/名单）与 CSS
src/game.js             # 游戏逻辑：数据表、战斗与成长、怪物 AI、渲染、输入、音效、存档
assets/sprites/*.png    # 10 张精灵图集（行=动画 idle/run/attack/hurt/die/jump，列=帧）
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
- **精灵图**：统一脚底锚点 `(ax, ay)` 与目标高度 `h`，`blitSprite(name, anim, frame, x, y, face, h)` 一行绘制任意角色动画；换色变体在加载时用 Canvas `getImageData` 调色生成，不额外增加体积。
- **手感**：可变跳跃高度、土狼时间、跳跃缓冲、冲刺无敌帧、受击无敌、暴击、命中停顿（hitstop）、屏幕震动、粒子/飘字/光环。
- **存档**：`localStorage` 键 `ak_adventure_save_v1`，每 5 秒及关键节点（暂停、死亡、通关、击败 Boss、返回标题）自动保存。
- **可测性**：内置 `window.__AK__` 调试钩子（`start/warp/warpX/god/state/level/equip/dmg/skill/killMobs/hurtBoss/exp/mapInfo`），配合 `tools/cdp.py` 可在无头浏览器中跑完整流程并截图。

## 已知限制

- 仅支持键盘操作（未做触屏虚拟摇杆）。
- 地图怪物按固定刷怪点生成，读档后地图会重置为初始怪物（等级、装备、金币、通关进度会保留）。
- 音效由 Web Audio 实时合成，首次点击/按键后才会出声（浏览器自动播放策略）。
