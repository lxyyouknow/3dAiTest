# AI 3D Skin Demo

一个纯 Web 的 Three.js 竖屏割草升级 Demo。主角自动瞄准并射击怪物，击杀后吸收经验升级，逐步解锁武器、鞋子、衣服和翅膀，进入 2 分钟生存阶段后挑战 Boss。

这个仓库现在已经整理成可直接 clone 的 git 项目，默认走“资源预加载 + 数据表预加载 + `game.html` 可玩入口”的模式。

## 直接试玩

### 通用方式

先安装 [Node.js](https://nodejs.org/)，然后在项目根目录运行：

```bash
npm start
```

这会自动：

1. 检查并安装依赖
2. 启动 Vite 本地服务
3. 自动打开 [http://127.0.0.1:5173/game.html](http://127.0.0.1:5173/game.html)

### 双击启动

- macOS：双击 [启动游戏.command](/Users/lxy/Documents/TestAi3DSkin/启动游戏.command)
- Windows：双击 [启动游戏.bat](/Users/lxy/Documents/TestAi3DSkin/启动游戏.bat)
- Linux / macOS 终端：运行 `sh ./启动游戏.sh`

### 手动开发

```bash
npm install
npm run dev
```

然后打开：

[http://127.0.0.1:5173/game.html](http://127.0.0.1:5173/game.html)

不要直接双击 `game.html` 或用 `file://` 打开，Vite 工程需要本地服务来解析模块和资源路径。

## 构建与预览

```bash
npm run build
npm run preview
```

## 操作方式

- `WASD` / 方向键：移动
- `Space`：跳跃（解锁翅膀技能后）
- 移动端：拖拽操作区域移动，点技能按钮触发跳跃
- 主角自动瞄准最近怪物并攻击
- 暂停 / 重开：底部 HUD 左侧按钮

## 项目结构

```text
TestAi3DSkin/
  game.html
  index.html
  package.json
  scripts/
    play.mjs
  public/
    game-assets/
      ai-generated/
      optimized/
      placeholders/
    gamedata/
      s_role_lev.json
      s_equip.json
      s_skill.json
      s_monster.json
      s_boss.json
      s_boss_attack.json
  src/
    game/
    game_data/
    services/
```

## 资源管理约定

所有静态资源统一放到 `public/game-assets/`，按职责拆分：

- `ai-generated/`：AI 生成的正式视觉资源
- `optimized/`：压缩过、适合移动端直接加载的 UI 或贴图
- `placeholders/`：没有正式资源时使用的占位 SVG / PNG

`ai-generated/` 内建议继续按类别拆：

- `environment/`
- `characters/`
- `enemies/`
- `equipment/`
- `ui/`
- `source/`：保留大图、合集图、原始生成图

当前仓库已经按这套思路整理过一轮：

- 运行时使用的 HUD 贴图统一放到 `public/game-assets/optimized/ui/`
- 环境 GLB 统一放到 `public/game-assets/models/environment/props/`
- AI 源图保留在 `public/game-assets/ai-generated/source/`
- 参考图、临时归档和未接入资源不再留在正式资源目录里

这样做的好处是：

- loading 阶段可以明确预加载核心资源
- 正式替换资源时不需要改游戏逻辑
- 后续接 AI 随机外观、CDN、图集压缩时结构稳定

## 数据表驱动约定

当前游戏已经改成“一张表一个 JSON + 一个 TS reader”的模式，静态表全部放在 `public/gamedata/`：

- `s_role_lev.json`：玩家等级成长、解锁装备 ID、基础数值
- `s_equip.json`：装备部位、装备加成、外观资源名、技能关联
- `s_skill.json`：技能效果、CD、图标、说明
- `s_monster.json`：怪物血量、攻击、移速、开放等级、特殊效果
- `s_boss.json`：Boss 基础属性、可用攻击组
- `s_boss_attack.json`：Boss 弹道类型与参数

对应解析层在 `src/game_data/`，统一由 `GameDataManager` 在 loading 阶段完成加载。

这套结构的目标是：

- 让策划可以独立调表
- 让玩法代码和数值配置分离
- 后续很容易接数据库、远端配置或运营活动表

## 现阶段 3D 方案

当前角色和怪物是程序化低模 3D 占位，不是最终量产资源，但它有几个优点：

- 已经支持真实朝向
- 已经支持跑步感和基础动作节奏
- 已经支持挂点装配：`rightHand`、`body`、`feet`、`back`
- 后续替换 GLB 时不需要重写玩法层

## 后续接 GLB 的建议

如果你后面拿到正式 3D 模型，建议直接准备：

- 主角：`hero.glb`
- 怪物：`monster-small.glb`、`monster-heavy.glb`、`boss.glb`
- 装备：`weapon.glb`、`shoes.glb`、`armor.glb`、`wings.glb`

推荐动画名：

- `idle`
- `run`
- `attack`
- `hit`
- `death`

推荐挂点名：

- `rightHand`
- `body`
- `feet`
- `back`

## 后续接 AI 外观生成

当前 Demo 已经预留了这条链路，后面如果要接后端 AI 随机外观，可以继续这样提需求：

```text
帮我把这个 demo 接入后端 AI 外观生成。
需求：升级时调用后端创建生成任务，后端调用图像模型生成装备图，图片上传对象存储，前端轮询任务状态，完成后替换本地预设外观。
```

建议接口：

```ts
POST /api/appearance/generate
body: {
  playerId: string;
  slot: "weapon" | "shoes" | "clothes" | "wings";
  level: number;
  equipId: number;
  styleSeed?: string;
}

GET /api/appearance/task/:taskId
response: {
  status: "pending" | "generating" | "ready" | "failed";
  assetUrl?: string;
  assetType?: "image" | "glb";
}
```

当前阶段优先返回图片 URL；正式 3D 化时优先返回 `.glb` URL。
