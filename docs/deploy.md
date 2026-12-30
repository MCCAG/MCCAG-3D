# 将 MCCAG 3D 放在原 MCCAG 服务器上

计划域名为 `3d.mccag.cn`。本版本只提供静态文件，适用于现有宝塔和 Nginx。主站的 `Website`、`Proxy`、统计和字体任务均无需调整。

1. 在宝塔新建单独的静态站点，绑定 `3d.mccag.cn`，根目录使用 `/www/wwwroot/MCCAG-3D/`。开发测试可先绑定测试域名或使用面板提供的访问限制。
2. 把静态部署包解压到该目录，确保 `index.html` 是根目录下的文件。不要解压到主站或 Proxy，也不要将整个源码仓库放进公开网站目录。
3. 需要上线时，在域名服务商将 `3d` 指向同一服务器或已配置的 CDN。给这个子域绑定有效证书并启用 HTTPS。注意私有代码仓库不会自动限制网站访问。
4. 使用 `index.html` 作为默认文档。无需 PHP、反向代理、跨域设置、数据库、定时任务或服务器渲染。沿用面板的静态站配置即可。
5. 确保站点根目录共 10 个文件，包含四个按需载入的装扮资源 `Equipment.png`、`EquipmentIcons.png`、`Items.png`、`wardrobe.webp`。浏览器访问后，确认示例皮肤和姿势缩略图出现，进入装扮区检查套装和双手持物。试一次本地 PNG 拖入、切换鱼眼、导出图片、刷新恢复。再切到动画，确认画幅与清晰度能切换，在支持 WebCodecs 的设备上试导出一段视频。线上站点需要 HTTPS 才能使用该接口。开发环境和正式域名的浏览器草稿相互独立，请用工程文件迁移。

头像站以后可用普通链接 `https://3d.mccag.cn/#avatar` 直接打开摄影的头像面板。该入口仅切换界面，沿用用户本机的 3D 工程。本版本没有修改头像站或增加跨站数据传输。

## 更新

先留存当前静态文件或上个部署包，上传新资源后最后替换 `index.html`，如有 CDN 缓存则刷新首页。JS、CSS 按内容生成版本文件名，可长期缓存。首页应重新验证。回滚时切回上一个包并刷新首页缓存。用户草稿保存在浏览器本地。

如需要手动配置，建议在这个子域自己的 server 块中采用以下最小规则，并避免和宝塔现有 location 重复。

```nginx
root /www/wwwroot/MCCAG-3D;
index index.html;
location = /index.html {
    add_header Cache-Control "no-cache";
}
location ~ ^/studio-[a-f0-9]{12}\.(css|js)$ {
    add_header Cache-Control "public, max-age=31536000, immutable";
}
location / {
    try_files $uri $uri/ =404;
}
```

所有图片、字体和脚本随包提供。如果自行设置 CSP，请允许本站静态文件、内联样式和本地 data / blob 图片。不要将离线单文件作为受严格脚本 CSP 限制的线上入口。
