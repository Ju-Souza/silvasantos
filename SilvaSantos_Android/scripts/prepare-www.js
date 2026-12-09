// Monta a pasta www/ (o conteúdo que vai dentro do app) a partir de src/.
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), src = path.join(root, 'src'), www = path.join(root, 'www');
fs.rmSync(www, { recursive: true, force: true });
fs.mkdirSync(path.join(www, 'fonts'), { recursive: true });
let html = fs.readFileSync(path.join(src, 'index.template.html'), 'utf8');
const marker = 'const TOKEN="__TOKEN__";';
if (!html.includes(marker)) throw new Error('Marcador não encontrado em index.template.html');
const at = html.lastIndexOf('<script>', html.indexOf(marker));
html = html.slice(0, at) + '<script src="xlsx-lite.js"></script>\n<script src="local-api.js"></script>\n' + html.slice(at);
html = html.replace('__TOKEN__', 'local');
fs.writeFileSync(path.join(www, 'index.html'), html);
for (const f of ['xlsx-lite.js', 'local-api.js']) fs.copyFileSync(path.join(src, f), path.join(www, f));
for (const f of ['logo.png', 'logo_light.png', 'favicon.png']) fs.copyFileSync(path.join(src, 'assets', f), path.join(www, f));
for (const f of fs.readdirSync(path.join(src, 'assets', 'fonts'))) fs.copyFileSync(path.join(src, 'assets', 'fonts', f), path.join(www, 'fonts', f));
console.log('www/ pronto');
