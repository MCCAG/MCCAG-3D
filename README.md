<div align="center">
  <img src="public/Logo.png" width="80" alt="MCCAG">
  <h1>MCCAG 3D</h1>
  <p>在电脑浏览器里给 Minecraft 皮肤做配件、画贴图、摆动作和拍照。</p>
</div>

![MCCAG 3D 的摄影工作区](docs/studio.png)

## 开始创作

- **摄影**　把 PNG 皮肤拖到画面里，选一个姿势。左键环绕，右键平移，滚轮缩放。选择标准、广角、鱼眼或正交，调整视角、畸变、布光和背景。按 F 重新取景。
- **建模**　在场景树中选择头部，用加号添加方块。拖动轴线或直接输入数值。用镜像复制做另一侧配件。部件可拖入分组，按 P 调整旋转轴心。双击或 Alt 单击可以直接选择方块。
- **绘制**　在模型和纹理画布上绘制，Alt 吸色，Shift 可画到透明外层，按住空格拖动旋转。未绑定纹理的方块会在第一次绘制时自动展开贴图。
- **动画**　移动时间线后再调部件，或按 K 记录关键帧，空格播放。可先试「生成挥手动画」。停在喜欢的一帧切到摄影，保留当前动作拍照。
- **保存**　Ctrl+S 下载完整的 `.mccag3d` 工程。切换电脑、浏览器或清除缓存前请保存工程。本地草稿只有最近一份。导出 PNG、GIF 时不带网格、操作手柄等界面元素。

## 文件兼容性

| 文件 | 支持范围 |
| --- | --- |
| 皮肤 PNG | 64×32、64×64、等比例高清皮肤，宽度为 64 的整数倍，最高 1024。支持宽臂与细臂 |
| `.bbmodel` | 读取 4.x 嵌套分组和 5.x 独立分组、方块、UV、内嵌 PNG、数值关键帧。外部 PNG 与模型一起拖入，按文件名匹配。导出 5.0 free 格式，保留方块、分组、分组动画和纹理 |
| `.mccag3d` | 本地完整工程，保留纹理、相机、灯光、背景、分组、轴心和动画。上限 32 MB、1024 部件、64 张纹理 |
| 成图 | PNG 长边 256–4096，GIF 长边 256–768、每秒 8–24 帧、最多 360 帧。可透明导出 |

Blockbench 互操作聚焦方块工作流。自由网格、插件、控制器、约束与 Molang 表达式不会在本应用执行。未支持的非方块元素会提示略过。部分曲线会近似转换，静态缩放可烘焙到方块尺寸。多层非等比缩放、元素级动画或复杂材质请保留原工程。格式说明见 [Blockbench 官方文档](https://blockbench.net/wiki/docs/bbmodel/)。

## 本地开发

使用 Node.js 24 和 npm，现代桌面浏览器需支持 WebGL 2。

```sh
npm ci
npm run dev
```

打开 [本地工作室](http://127.0.0.1:3915/)，保存源码后刷新页面。`npm run check` 执行严格 TypeScript 检查、核心流程测试和生产构建。

- `dist/` 为静态站点。服务器无需安装 Node.js。`release/MCCAG-3D.html` 可离线双击打开。
- `npm run smoke` 用本地 Playwright 检查实际浏览器行为。使用现有 Playwright 时，`MCCAG_PLAYWRIGHT` 指向其 `index.mjs`，`MCCAG_CHROME` 指向 Chromium 可执行文件。可用 `MCCAG_TEST_URL` 指定本地预览地址。
- `src/project.ts` 定义场景，`actions.ts` 处理变换和插值，`blockbench.ts` 处理格式互通。`stage.ts` 和 `mesh.ts` 处理渲染，`studio.ts` 管理编辑会话。
- 编辑发生在浏览器中。无需登录，文件不上传，不依赖主站 Proxy。建议使用独立子域，详见[同机部署](docs/deploy.md)。

## 来源

项目沿用 [MCCAG v4](https://github.com/MCCAG/MCCAG-v4) 的标志、示例皮肤和像素字子集。代码许可见 [LICENSE](LICENSE)，依赖及素材见 [说明](NOTICE.md)。
