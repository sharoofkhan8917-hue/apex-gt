import esbuild from 'esbuild';
import fs from 'fs';
import path from 'path';

const ARTIFACT_OUT =
  '/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/e9a7881f-7d32-4dee-afbd-027842354471/apex_gt_racing.html';

const result = await esbuild.build({
  entryPoints: ['src/main.js'],
  bundle: true,
  minify: true,
  format: 'iife',
  target: ['es2020'],
  define: { 'import.meta.url': 'window.location.href' },
  write: false,
});

const jsCode = result.outputFiles[0].text;
const template = fs.readFileSync('src/template.html', 'utf8');
// Avoid `$` replacement pitfalls in String.replace by using a replacer function
const finalHtml = template.replace('/*__INLINE_BUNDLE__*/', () => jsCode.replace(/<\/script/gi, '<\\/script'));

fs.mkdirSync('dist', { recursive: true });
fs.writeFileSync('dist/index.html', finalHtml, 'utf8');
fs.mkdirSync(path.dirname(ARTIFACT_OUT), { recursive: true });
fs.writeFileSync(ARTIFACT_OUT, finalHtml, 'utf8');

console.log(`Built dist/index.html (${Math.round(finalHtml.length / 1024)} KB)`);
console.log(`Copied artifact to ${ARTIFACT_OUT}`);
