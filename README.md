<div align="center">

<img src="docs/banner.png" width="100%" alt="MCCAG 3D Studio · 晚霞下的像素山谷">

# 🎬 MCCAG 3D · Minecraft 皮肤工作室

_Minecraft Cute Avatar Generator · 3D Studio_<br>在樱花树下挥挥手，把喜欢的一帧拍成头像。

[![MCCAG 3D v0.5.0](https://img.shields.io/badge/MCCAG%203D-v0.5.0-8767bf)](#updates) [![TypeScript 7.1](https://img.shields.io/badge/TypeScript-7.1-3178c6?logo=typescript&logoColor=white)](package.json) [![Three.js · WebGL 2](https://img.shields.io/badge/Three.js-WebGL%202-36aea6?logo=threedotjs&logoColor=white)](src/stage.ts) [![License GPL v3](https://img.shields.io/badge/License-GPLv3-8871d7)](LICENSE)

**[🚀 快速开始](#quick-start)** · [示例工程](#gallery) · [工作区](#studio) · [导出](#formats) · [开发](#development)

</div>

<a name="gallery"></a>

## 📖 项目简介

在电脑浏览器里打开 MCCAG 3D，拖入一张 Minecraft 皮肤，就能画贴图、做配件、搭场景、拍动画。也可以接着编辑 [MCCAG V4](https://github.com/MCCAG/MCCAG-v4) 导出的姿势。无需登录，文件留在本机。

<div align="center">
  <a href="examples/晴空贴纸.mccag3d"><img width="18%" src="docs/sticker.webp" alt="晴空贴纸 · 眨眼的圆形头像"></a>
  <a href="examples/星翼晴空.mccag3d"><img width="18%" src="docs/portrait.webp" alt="星翼晴空 · 戴着王冠的半身像"></a>
  <a href="examples/樱花小径.mccag3d"><img width="18%" src="docs/garden.webp" alt="樱花小径 · 灯笼和樱花树下的角色"></a>
  <a href="examples/糖果影棚.mccag3d"><img width="18%" src="docs/candy.webp" alt="糖果影棚 · 环形灯前的角色"></a>
  <a href="examples/星翼运镜.mccag3d"><img width="18%" src="docs/orbit.gif" alt="星翼运镜 · 镜头绕着挥手的角色移动"></a>
  <br>
  <sub>同一张<a href="public/Default.png">示例皮肤</a>，五份可编辑工程。点图查看对应文件。</sub>
</div>

> [!TIP]
> 想让自己的角色也挥手？[启动编辑器](#quick-start)后，把 `examples/星翼运镜.mccag3d` 拖进画布，点「导入皮肤」换上自己的 PNG，按空格播放。

| 示例工程 | 打开后试试 |
| --- | --- |
| [晴空贴纸](examples/晴空贴纸.mccag3d) | 点「导入皮肤」换成自己的角色，保留表情、圆形选区和白色描边 |
| [星翼晴空](examples/星翼晴空.mccag3d) | 切换全身、半身和鱼眼俯拍三个机位，或把[星翼王冠](examples/星翼王冠.mcmodel)戴到别的角色头上 |
| [樱花小径](examples/樱花小径.mccag3d) | 从全景切到近照，分别导出空镜和透明人物。也可以只取走[整套布景](examples/樱花小径.mcmodel) |
| [糖果影棚](examples/糖果影棚.mccag3d) | 在「打光」里选中[环形灯](examples/环形灯.mcmodel)，调节自发光，再用面光源照亮角色 |
| [星翼运镜](examples/星翼运镜.mccag3d) | 在时间线上单独移动右臂或镜头的关键帧，改变挥手和运镜的节奏 |

<a name="updates"></a>

## V0.5.0 · 2026.12.30

- **建模**　现在有 9 种基础形状和 3 种人形。添加圆环后，可以直接改半径、管径和细分。
- **打光**　在动画或摄影里，左侧选光源，右侧调参数。也可以直接点画面中的角色，调整随模型保存的自发光。
- **动画**　时间线按对象分组，可折叠、缩放和调高。画面左下角可选画幅、清晰度和帧率，支持导出最高 4K 的无声视频。
- **摄影**　姿势、头像、机位、光影、背景和特效集中在底部。套用头像模板时，可以只换风格，保留自己的构图。

<details>
<summary><b>查看 V0.4 及更早版本的更新记录</b></summary>

| 版本 | 主要变化 |
| --- | --- |
| [V0.4.0](https://github.com/MCCAG/MCCAG-3D/commit/871277aba022f2e3b14a60e22bec8b063a1ab0b0) | 场景库、头像模板、分层渲染、多人合影与批量出图 |
| [V0.3.0](https://github.com/MCCAG/MCCAG-3D/commit/9362851499d194c2b0afe4930f540277efc79518) | 动画与摄影分别保存机位，增加镜头关键帧和运镜 GIF |
| [V0.2.0](https://github.com/MCCAG/MCCAG-3D/commit/668b3276e4ffc42cdd49a04d606f06c9b58f84d0) | 原生工程与模型格式、来源记录、分区右键菜单和六色主题 |
| [V0.1.0](https://github.com/MCCAG/MCCAG-3D/commit/3ed3c3bdc1414f4ee6b6905e09211af8161ebd2c) | 四个工作区、方块编辑、配件挂载、收藏机位与四面展示图 |

</details>

<a name="quick-start"></a>

## 🚀 快速开始

准备好 [Node.js](https://nodejs.org/) 22.16 或更高版本、npm 和支持 WebGL 2 的桌面浏览器。如果已[下载源码 ZIP](https://github.com/MCCAG/MCCAG-3D/archive/refs/heads/main.zip)，解压后进入项目目录，只需执行最后两行。

```sh
git clone https://github.com/MCCAG/MCCAG-3D.git
cd MCCAG-3D
npm ci
npm run dev
```

1. **打开工作室。** 在电脑上访问 [本地编辑器](http://127.0.0.1:3915/)，也可[直接进入头像面板](http://127.0.0.1:3915/#avatar)。
2. **换皮肤。** 把自己的 PNG 拖进画布，或先打开[示例工程](#gallery)，再点「导入皮肤」。
3. **拍张头像。** 在「摄影」底部选姿势和机位，滚轮缩放，按 **F** 重新取景。点右上角「导出」，选择尺寸和格式。
4. **保留工程。** 按 **Ctrl+S** 保存 `.mccag3d`，下次拖回画布就能接着做。只想分享配件时，右键单击对应分组，选「导出所选模型」。

**离线使用**　执行 `npm run build`，双击生成的 `release/MCCAG-3D.html` 即可。离线网页内含编辑器和素材，示例工程在 [examples](examples) 目录。

<details>
<summary><b>从 MCCAG V4 带入自己的 3D 造型</b></summary>

在 [MCCAG V4 的 3D 自定义](https://mccag.cn/#model=rig) 里导出姿势 JSON。回到 MCCAG 3D，点左上角工程名，选择 **MCCAG 姿势 → 打开姿势文件**。导入会替换主角的姿势、装扮和布景，保留当前皮肤。

也可以粘贴完整的 MC1 离线分享内容。只有短码或短链接时，先在 V4 里打开并导出姿势。两边只交换共同支持的参数，完整镜头、动画和摄影特效请另存为 `.mccag3d`。

</details>

<a name="studio"></a>

## 🎨 四个工作区

<div align="center">
  <a href="docs/emission.png"><img width="48%" src="docs/emission.png" alt="摄影工作区 · 左侧选择环形灯，右侧调节自发光"></a>
  <a href="docs/animation.png"><img width="48%" src="docs/animation.png" alt="动画工作区 · 分别编辑镜头、头部和右臂的关键帧"></a>
</div>

| 工作区 | 常用操作 |
| --- | --- |
| **建模** | 添加[基础形状与人形](docs/shapes.png)，或从[场景库](docs/scenes.png)选择布景和道具。按住 **Ctrl** 多选，**Ctrl+G** 编组，**W / E / R / P** 分别移动、旋转、缩放和调整轴心 |
| **绘制** | 选画笔后在模型或贴图上画，范围可限定在当前面、当前部件或整张贴图。**Alt** 取色，**Shift** 画到透明外层。局部换色可保护共享像素，接缝检查可对比方块的相邻边 |
| **动画** | 选部件或镜头，按 **K** 打帧。拖动菱形改变时间，按住 **Shift** 暂停吸附。点击秒数精确定位，**← / →** 切换关键帧，**Delete** 删除当前帧 |
| **摄影** | 从[头像模板](docs/avatar.png)或[节日造型](docs/festive.png)开始，调整五官、关节、服饰和持物。可保存 12 个机位，也能在[渲染图片](docs/render.png)里分别输出场景、人物或所选部件 |

**画布操作**　默认左键点选、拖动旋转。使用画笔等工具时，左键执行当前操作。中键拖动始终旋转，右键拖动平移，右键单击打开当前位置的菜单。

<details>
<summary><b>💡 怎么打光、拍合影和做运镜？</b></summary>

- **搭景与取景**　场景库提供 6 套布景和 12 个道具。建模和绘制使用均匀的工作照明，调整观察视角不会改变摄影构图。要沿用当前角度，选「用此视角拍摄」。
- **灯光与自发光**　摄影与动画共享[场景灯光](docs/lighting.png)。点光源、面光源、聚光灯和平行光合计最多 8 盏。灯光的位置和方向可打帧，光色和强度全程生效。自发光只改变模型本身的亮度，照亮周围物体需要添加光源。
- **头像与合影**　可用 24 种原站姿势、12 套节日造型、12 套风格模板和 8 个候选角度。「创作 → 多人合影」支持最多 10 人、5 种站位，可先预览再应用。
- **动作与运镜**　「动作组合」提供 12 个基础动作。空镜头轨可生成推近、环绕和转一圈，也可以让镜头跟随部件。片段单独保存画幅和镜头，切回摄影会恢复原来的构图。
- **定格拍摄**　播放时按空格暂停，点时间线右侧的相机按钮「定格到摄影」，选择是否沿用动画镜头。在部件轨临时转动视角后，移动时间指针或播放即可回到片段镜头。导出使用片段镜头。

</details>

<details>
<summary><b>🖱️ 右键菜单、主题和草稿在哪里？</b></summary>

| 右键单击 | 可以做什么 |
| --- | --- |
| 左上角工程名 | 新建、打开、改名、署名、保存、查看最近草稿 |
| 场景树或模型 | 聚焦、镜像复制、挂载配件、编组、导出模型和查看模型信息 |
| 打光栏 | 调整、复制、开关或删除光源 |
| 贴图或绘制画布 | 替换贴图、吸取颜色、改画笔大小和切换镜像绘制 |
| 时间线 | 定位、复制、粘贴或删除关键帧，调整过渡，定格拍摄 |
| 摄影画布、收藏机位或属性 | 调整构图、切换镜头、保存或重命名机位，重置单个参数 |

悬停在「主题」上选择[六种界面配色](docs/themes.png)，偏好存在本机。「背景」里的[预设、透明和自定义图片](docs/background.png)随工程保存，参与渲染。

各标签页独立保存草稿。点工程名进入「最近草稿」，可打开、下载或删除草稿。模板和配件库也存在当前浏览器，换设备、清理网站数据或移动离线网页前请先导出。

</details>

<a name="formats"></a>

## 🗂️ 文件格式与导出

| 文件 | 支持范围 |
| --- | --- |
| 皮肤 PNG | 64 × 32、64 × 64 或等比例高清皮肤。宽度是 64 的整数倍，最大 1024 px。支持宽臂和细臂 |
| `.mccag3d` | 完整工程，保留模型、贴图、场景、灯光、机位、动画、工作区和出图设置。可读取 V0.1 至 V0.4 的工程 |
| `.mcmodel` | 可单独打开或挂载的模型、布景或配件。保留当前姿势、曲面参数、轴心、UV、自发光、随组灯光和引用的整张贴图 |
| `.bbmodel` | 支持 Blockbench 4.x / 5.x 方块模型、分组、UV 和数值关键帧。可导出 5.0 free 格式。试用[星翼王冠](examples/星翼王冠.bbmodel) |
| `.geo.json` | 导入基岩版方块骨骼、轴心、箱式 UV 和逐面 UV。多模型文件读取首个可用模型 |
| PNG、JPEG、WebP | 宽高各 64–4096 px。透明图片选 PNG 或 WebP，还能生成[四面展示图](docs/sheet.png) |
| GIF | 长边 256–768 px，8–24 帧/秒，最多 360 帧，支持透明 |
| [MP4、WebM](docs/video.png) | 无声 H.264 或 VP9 视频。默认 16∶9、1080p、30 帧/秒，支持 720p 至 4K、12 至 60 帧/秒。透明区域使用白底 |

> [!NOTE]
> 视频导出依赖浏览器和设备的 WebCodecs 编码器。在线部署请启用 HTTPS。若当前设置不可用，可切换格式、降低清晰度或导出 GIF。

<details>
<summary><b>📦 批量出图、模型兼容性和文件来源</b></summary>

- **[套图与批量](docs/delivery.png)**　从「创作」进入。默认输出 1024 px 的头像、长边 2048 px 的透明立绘和四面图，以及长边 512 px 的 GIF。单项直接下载，多项打包 ZIP。
- **批量换肤**　每批最多 50 张皮肤，按角色分文件夹，以 48 MiB 为目标分包。默认移除合影人物与客户文字，可手动保留。取消后保留已完成的部分，出图包不带工程和源贴图。
- **我的模板**　默认用示例皮肤替换主角，移除合影角色、作者和客户文字。自定义配件、布景、原背景图和署名可单独选择保留。
- **模型互通**　外部 PNG 和模型一起拖入，按文件名匹配。[Blockbench](https://blockbench.net/wiki/docs/bbmodel/) 导入会略过自由网格等非方块元素，不执行插件、控制器、约束或 Molang 表达式。曲面导出为三角网格，复杂动画和缩放可能近似转换。需要保留可编辑的曲面参数时请另存原生格式。
- **文件来源**　两种原生文件的开头都记录生成工具、网站、来源和可选署名。右键选「查看模型信息」即可读取。记录可编辑，不能证明作者身份。详见[文件格式与溯源](docs/formats.md)。

</details>

<a name="development"></a>

## 🛠️ 本地开发与部署

按[快速开始](#quick-start)启动开发服务器。保存源码后刷新页面即可预览。

| 命令 | 用途 |
| --- | --- |
| `npm run check` | 严格 TypeScript 检查、核心测试与生产构建 |
| `npm run build` | 生成静态站点 `dist/` 和离线网页 `release/MCCAG-3D.html` |
| `python tools/package.py` | 构建后生成静态站 ZIP 与 tar.gz，压缩包根目录包含首页 |

部署时把 `dist/` 中的文件放到独立站点根目录，服务器无需安装 Node.js。可用 `/#avatar` 直接进入头像面板。详见[部署说明](docs/deploy.md)。

<details>
<summary><b>浏览器测试、打包样例与源码索引</b></summary>

浏览器测试需要本机的 Playwright 和 Chromium。可将 `MCCAG_PLAYWRIGHT` 指向 Playwright 的 `index.mjs`，`MCCAG_CHROME` 指向浏览器可执行文件。用 `MCCAG_TEST_URL` 指定本地预览地址。

| 命令 | 检查内容 |
| --- | --- |
| `npm run smoke` | 镜头、贴图、关键帧、导出与草稿恢复 |
| `npm run smoke:files`、`npm run smoke:menus` | 工程、配件、文件来源与各工作区菜单 |
| `npm run smoke:camera`、`npm run smoke:studio` | 鼠标手势、分组时间线、运镜、灯光、曲面与多草稿 |
| `npm run smoke:creation` | 搭景、装扮、绘制、分层渲染和批量交付 |
| `npm run smoke:video -- --4k` | 实际编码并回读横屏、竖屏和 4K 视频 |
| `npm run smoke:site` | 在回环地址加载静态站 ZIP，执行六套浏览器测试。加 `-- --scene` 可单独检查场景与摄影 |

执行 `npm run showcase` 从网页导出示例工程、独立模型、PNG 和 GIF，并更新工作区预览图。可再运行视频测试生成视频样例。最后执行 `python tools/package.py --examples` 打包离线网页、说明和样例。

| 模块 | 源码 |
| --- | --- |
| 工程与编辑 | [场景定义](src/project.ts) · [编辑会话](src/studio.ts) · [本地草稿](src/storage.ts) · [独立模型](src/mcmodel.ts) |
| 建模与绘制 | [基础形状](src/shapes.ts) · [网格](src/mesh.ts) · [画笔](src/paint.ts) · [贴图坐标](src/uv.ts) |
| 动画与摄影 | [时间线](src/timeline.ts) · [镜头插值](src/cameraMotion.ts) · [打光](src/lightPanel.ts) · [场景渲染](src/stage.ts) |
| 文件与输出 | [Blockbench](src/blockbench.ts) · [图片渲染](src/renderDialog.ts) · [视频编码](src/video.ts) · [视频封装](src/movie.ts) |

</details>

## 🙏 致谢与反馈

感谢 [MCCAG V4](https://github.com/MCCAG/MCCAG-v4) 的贡献者和提供皮肤、作品与反馈的玩家。MCCAG 3D 沿用了原站的标志、示例皮肤、像素字和部分造型素材。

遇到问题可以[提交 Issue](https://github.com/MCCAG/MCCAG-3D/issues)。请附上浏览器版本、所在工作区和复现步骤。分享工程或模型前，请先检查内嵌贴图与署名。

## 📄 许可证

项目代码采用 [GNU GPL v3.0](LICENSE)。第三方依赖、字体和美术素材保留各自许可，详见[素材和依赖](NOTICE.md)与[装备素材说明](public/Equipment-NOTICE.txt)。

---

<div align="center">

**喜欢 MCCAG 3D？欢迎点亮一颗 ⭐ Star**

Made with ❤️ by [Keishi](https://github.com/Natsusomekeishi)

[项目主页](https://github.com/MCCAG) · [MCCAG 头像站](https://mccag.cn/) · [QQ 交流群 597688340](https://qm.qq.com/q/apvmPE1Wes) · [爱发电](https://afdian.com/a/Keishi/)

</div>
