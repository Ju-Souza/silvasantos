// Depois de "cap add android": aplica os ícones do app.
const fs = require('fs'), path = require('path');
const from = path.join(__dirname, '..', 'android-icons'), to = path.join(__dirname, '..', 'android', 'app', 'src', 'main', 'res');
if (!fs.existsSync(to)) throw new Error('Projeto android/ não encontrado. Rode "npx cap add android" primeiro.');
(function copy(a, b) {
  for (const e of fs.readdirSync(a, { withFileTypes: true })) {
    const s = path.join(a, e.name), d = path.join(b, e.name);
    if (e.isDirectory()) { fs.mkdirSync(d, { recursive: true }); copy(s, d); } else fs.copyFileSync(s, d);
  }
})(from, to);
console.log('Ícones aplicados');
