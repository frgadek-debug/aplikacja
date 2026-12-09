/**
 * Builds a single self-contained HTML file of the web app (scripts and fonts inlined), used for
 * click-through previews where only one file can be hosted.
 *
 * Usage: node scripts/build-preview.mjs [out.html]
 */
import { execSync } from 'node:child_process';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const app = resolve(import.meta.dirname, '../apps/mobile');
const dist = join(app, 'dist-preview');
const out = resolve(process.argv[2] ?? join(app, 'preview.html'));

execSync(`npx expo export --platform web --output-dir dist-preview --clear`, {
  cwd: app,
  stdio: 'inherit',
  env: { ...process.env, TERMINAI_SINGLE_BUNDLE: '1' },
});

let html = readFileSync(join(dist, 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script src="([^"]+)" defer><\/script>/g)];
const lazy = readdirSync(join(dist, '_expo/static/js/web')).filter((f) => !scripts.some((s) => s[1].endsWith(f)));
if (lazy.length) throw new Error(`Unexpected lazy chunks: ${lazy.join(', ')}`);

const fontData = (url) => `data:font/ttf;base64,${readFileSync(join(dist, url)).toString('base64')}`;
for (const [tag, src] of scripts) {
  let js = readFileSync(join(dist, src), 'utf8');
  js = js.replace(/"(\/assets\/[^"]+\.ttf)"/g, (_, url) => JSON.stringify(fontData(url)));
  // Inline as a classic script; "</script" inside the bundle must not end the tag.
  html = html.replace(tag, () => `<script>${js.replace(/<\/script/gi, '<\\/script')}</script>`);
}

// Inline scripts run before the body is parsed; move them to the end of <body> like `defer`.
const inline = [...html.matchAll(/<script>[\s\S]*?<\/script>/g)].map((m) => m[0]);
for (const s of inline) html = html.replace(s, () => '');
// Function replacers: bundles contain `$&`-like sequences that string replacements would expand.
html = html.replace('</body>', () => `${inline.join('\n')}\n</body>`);

// The router reads the path; the preview may be served from any path, so start at "/".
html = html.replace(
  '<head>',
  `<head>\n<script>try{history.replaceState(null,'','/')}catch(e){}</script>`,
);
html = html.replace(/<link rel="icon"[^>]*>/, '');
html = html.replace(
  /<title>[^<]*<\/title>/,
  `<title>TerminAI podgląd</title>\n<meta name="claude:search" content="Podgląd aplikacji TerminAI: ekran powitalny, ustawienie własnej firmy w pięciu krokach (branża, nazwa i podpis, godziny, usługi z cenami, poziom AI) albo przykładowa firma glazurnicza. W przykładzie: ekran Dziś z talią spraw do decyzji, skrzynka wiadomości z wielu kanałów, kalendarz tygodnia z płytek i ustawienia asystenta AI. Dane są przykładowe.">`,
);
writeFileSync(out, html);
console.log(`Preview written to ${out} (${(html.length / 1024 / 1024).toFixed(2)} MB)`);
