/**
 * Expo Hosting не отдаёт файлы с квадратными скобками в имени ([code]-….js) —
 * вместо JS приходит HTML, и страницы /country/…, /university/… не открываются.
 * Скрипт переименовывает такие чанки после `expo export` и обновляет ссылки на них.
 * Запуск: node scripts/fix-web-chunks.mjs [папка экспорта, по умолчанию dist]
 */
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(process.argv[2] ?? 'dist');
const jsDir = path.join(root, '_expo/static/js/web');
if (!fs.existsSync(jsDir)) {
  console.error(`Нет папки ${jsDir}: сначала выполните expo export --platform web`);
  process.exit(1);
}

const renames = new Map();
for (const name of fs.readdirSync(jsDir)) {
  if (!/[[\]]/.test(name)) continue;
  const safe = name.replace(/\[/g, '_').replace(/\]/g, '_');
  fs.renameSync(path.join(jsDir, name), path.join(jsDir, safe));
  renames.set(name, safe);
}

const walk = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));

let patched = 0;
for (const file of walk(root).filter((f) => /\.(js|html|json)$/.test(f))) {
  let text = fs.readFileSync(file, 'utf8');
  let changed = false;
  for (const [from, to] of renames) {
    if (text.includes(from)) {
      text = text.split(from).join(to);
      changed = true;
    }
  }
  if (changed) {
    fs.writeFileSync(file, text);
    patched++;
  }
}
console.log(`Переименовано чанков: ${renames.size}, обновлено файлов: ${patched}`);
