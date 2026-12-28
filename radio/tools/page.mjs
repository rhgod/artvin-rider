// index.html'i tek dosyaya çevirir (dist/index.html), dinleme sayfasını göndermek için.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r/g, '');
const strip = (s) => s.replace(/^import .*\n/gm, '').replace(/^export (?!default)/gm, '');
const page = read('index.html');
const code = ['src/notation.js', 'src/arrange.js', 'src/radio.js'].map((f) => strip(read(f)));
for (const [, name, file] of page.matchAll(/^import (\w+) from '\.\/(songs\/.*)';$/gm)) // her şarkı kendi kapsamında
  code.push(`const ${name} = (() => {\n${strip(read(file)).replace(/^export default /m, 'return ')}})();`);
mkdirSync(new URL('../dist/', import.meta.url), { recursive: true });
writeFileSync(new URL('../dist/index.html', import.meta.url), page.replace(/<script type="module">\n(import .*\n)+/, () => `<script type="module">\n${code.join('\n')}\n`));
