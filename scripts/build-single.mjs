/**
 * 单文件打包：vite build → 把 JS/CSS/贴图全部内联进一个 HTML。
 * 产物 dist/素质四连.html，可直接通过聊天工具/隔空投送发到手机浏览器打开。
 * 用法：npm run build:single
 */
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const DIST = 'dist';
execSync('npx vite build', { stdio: 'inherit' });

let html = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
const readAsset = (ref) => fs.readFileSync(path.join(DIST, ref.replace(/^\.?\//, '')), 'utf8');

html = html.replace(/<link rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/g,
  (_, href) => `<style>${readAsset(href)}</style>`);
html = html.replace(/<script type="module"[^>]*src="([^"]+)"[^>]*><\/script>/g,
  (_, src) => `<script type="module">${readAsset(src)}</script>`);

// 贴图 → dataURL 映射，由 src/ui/sprites.ts 的 load() 读取
const map = {};
const walk = (dir) => {
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f);
    if (fs.statSync(p).isDirectory()) walk(p);
    else if (/\.(png|jpe?g|webp)$/i.test(f)) {
      const key = '/' + path.relative('public', p).split(path.sep).join('/');
      const mime = /\.png$/i.test(f) ? 'image/png' : /\.webp$/i.test(f) ? 'image/webp' : 'image/jpeg';
      map[key] = `data:${mime};base64,` + fs.readFileSync(p).toString('base64');
    }
  }
};
walk(path.join('public', 'assets'));
html = html.replace('<head>', `<head>\n  <script>window.__ASSETS__=${JSON.stringify(map)};</script>`);

if (/\bsrc="\.?\/?assets\//.test(html)) console.warn('警告：HTML 中仍有未内联的本地资源引用');

const out = path.join(DIST, '星穹圣殿.html');
fs.writeFileSync(out, html);
console.log(`单文件已生成: ${out} (${(fs.statSync(out).size / 1024).toFixed(0)} KB)`);
