# 素材和依赖

- 本项目代码按 GNU GPL v3.0 提供，全文见 `LICENSE`。
- `public/Logo.png`、`public/Default.png` 和 `public/Font.ttf` 来自项目方提供的 MCCAG v4 站点。字体文件为原站 Zpix 子集。第三方字体和美术素材保留各自权利，公开分发前按项目方的授权范围处理。
- 浏览器运行时使用 Three.js 及其随附的 fflate（均为 MIT）、Lucide（ISC 与 MIT）和 gifenc 1.0.3（MIT）。gifenc 来自 MCCAG v4，见 `src/vendor/gifenc.LICENSE.txt`。构建时将这些许可文本放入站点和离线包。
- 头像兼容代码和美术资源取自项目方提供的 MCCAG v4.8 工作树（`34dabab`）。`src/mccag/` 包含参数与离线分享解析、表情、背景和装扮模块。本项目调整了入口、依赖和数据组织，从原站数据中提取姿势名称及节日预设，另行实现 3D 取景、关节、装扮挂接、后期与交互。
- `Equipment.png`、`EquipmentIcons.png`、`Items.png`、`wardrobe.webp` 的来源和授权范围请查阅 `public/Equipment-NOTICE.txt`。其中的第三方图像不属于本项目代码许可范围。
- Blockbench 工程按公开数据格式读取和写入。MCCAG 3D 是独立项目，不要求安装 Blockbench。
- Minecraft 名称及相关商标属于各自权利人。本项目与 Mojang 或 Microsoft 没有官方关联。
