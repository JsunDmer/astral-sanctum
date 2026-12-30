# 星穹圣殿 · Astral Sanctum

单机 ATB 爬塔 RPG。带领 6 人小队挑战 20 层星穹圣殿，在 HD-2D 场景中编成前卫与后备，通过 **破防 → 倒地 → 挑飞 → 落地追击** 完成四重连携。

## 玩法

- ATB 行动条、技能冷却、前后卫切换与 Boss 行动预告。
- 战斗、精英、休整、宝箱、商店和奇遇节点，搭配金币、道具与遗物构筑。
- 英雄升级、转职、星级成长和招募；支持浏览器本地存档与爬塔断点续玩。
- 键盘：`1/2/3` 技能，`A` 普攻，`S` 切换，`Q` 星辉连携，`4/5/6` 道具，`F` 自动，`X` 倍速，`M` 静音，`Esc` 返回或暂停；也可使用鼠标操作。

## 安装与运行

需要 Node.js 20+ 和 npm。

```sh
npm ci
npm run dev
```

打开终端输出的本地地址即可游玩，无需后端服务。

## 测试与构建

```sh
npm test
npm run typecheck
npm run build:single
```

单文件构建产物为 `dist/星穹圣殿.html`，包含脚本、样式和图片资源，可直接用浏览器打开。构建时 Vite 会提示约 806 kB 的 JavaScript 包超过默认体积阈值；当前为体积警告，不影响构建。

## 仓库

https://github.com/JsunDmer/astral-sanctum
