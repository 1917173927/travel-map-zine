# Travel Map Zine · 旅行摄影地图

为旅行照片叠加真实的道路与水系。地图、标注和摄影底片分层保存，方便单独调整。

## 安装

将本仓库克隆到 Codex 的 skills 目录。在仓库目录下使用 Node.js 24 和 curl，运行 `npm install --no-audit --no-fund`。Windows PowerShell 可使用 `npm.cmd`。中文标注需要本机支持相应字体。

## 使用

在 Codex 中调用 `$travel-map-zine`，附照片和拍摄区域。例如「按色彩排九宫格，把九张地图摄影作品按发布顺序分别导出」。

九宫格只作排版预览。每张发布图保留原片方向、完整构图和像素尺寸，序号只放在文件名中。渲染器会检查合成图和透明地图层的尺寸。

## 手动渲染

复制 assets 到独立工作目录下的 layout 文件夹，参照 [SKILL.md](SKILL.md) 调整地理范围、画幅、文字和保护区域。东京模板仅供示范，红点为示例。以下命令从仓库根目录运行。

```sh
node scripts/render.cjs /path/to/photo.jpg /path/to/layout /path/to/travel
```

输出原尺寸 PNG、透明地图 PNG、分层 PSD 和缩略预览。照片在本地处理，下载地图瓦片会向 OpenFreeMap 请求对应地区的瓦片编号。保留 OpenFreeMap、OpenMapTiles 与 [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) 署名。
