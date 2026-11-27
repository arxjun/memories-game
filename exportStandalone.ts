import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { build as viteBuild } from 'vite';

let cachedTemplateHtml: string | null = null;
let pendingTemplateBuild: Promise<string> | null = null;

const ONLINE_URL_TOKEN = '__KALIKKALAM_ONLINE_URL_JSON__';

function collectReferencedAssets(rootDir: string, sources: string[]): Record<string, string> {
  const assetsDir = path.join(rootDir, 'src', 'assets', 'images');
  const assetMap: Record<string, string> = {};
  if (!fs.existsSync(assetsDir)) return assetMap;

  const files = fs.readdirSync(assetsDir);
  for (const filename of files) {
    const webPath = `/src/assets/images/${filename}`;
    const matched = sources.some((src) => src.includes(webPath));
    if (!matched) continue;

    const fullPath = path.join(assetsDir, filename);
    if (!fs.statSync(fullPath).isFile()) continue;
    const ext = path.extname(filename).toLowerCase();
    const mime =
      ext === '.png'
        ? 'image/png'
        : ext === '.webp'
          ? 'image/webp'
          : ext === '.svg'
            ? 'image/svg+xml'
            : 'image/jpeg';
    const base64 = fs.readFileSync(fullPath).toString('base64');
    assetMap[webPath] = `data:${mime};base64,${base64}`;
  }

  return assetMap;
}

function removeTagBySubstring(html: string, pattern: RegExp): string {
  return html.replace(pattern, () => '');
}

const standalonePwaStubPlugin = {
  name: 'standalone-pwa-stub',
  resolveId(id: string) {
    if (id === 'virtual:pwa-register') return '\0virtual:pwa-register';
    return null;
  },
  load(id: string) {
    if (id === '\0virtual:pwa-register') {
      return 'export function registerSW() { return async () => {}; }';
    }
    return null;
  },
};

async function compileStandaloneTemplate(rootDir: string): Promise<string> {
  const outDir = path.join(os.tmpdir(), `kalikkalam-standalone-${process.pid}-${Date.now()}`);
  try {
    await viteBuild({
      root: rootDir,
      configFile: false,
      publicDir: false,
      plugins: [react(), tailwindcss(), standalonePwaStubPlugin],
      resolve: {
        alias: {
          '@': rootDir,
        },
      },
      base: './',
      logLevel: 'warn',
      build: {
        outDir,
        emptyOutDir: true,
        cssCodeSplit: false,
        modulePreload: false,
        assetsInlineLimit: 0,
        chunkSizeWarningLimit: 25_000,
        rollupOptions: {
          output: {
            format: 'iife',
            name: 'KalikkalamApp',
            entryFileNames: 'bundle.js',
            assetFileNames: 'bundle.[ext]',
          },
        },
      },
    });

    const indexPath = path.join(outDir, 'index.html');
    const jsPath = path.join(outDir, 'bundle.js');
    const cssPath = path.join(outDir, 'bundle.css');

    let html = fs.readFileSync(indexPath, 'utf8');
    const rawJs = fs.existsSync(jsPath) ? fs.readFileSync(jsPath, 'utf8') : '';
    const rawCss = fs.existsSync(cssPath) ? fs.readFileSync(cssPath, 'utf8') : '';

    const assetMap = collectReferencedAssets(rootDir, [html, rawJs, rawCss]);

    // Replace favicon with inlined crest asset if present, and remove un-inlinable og:image relative paths
    const crestDataUri = assetMap['/src/assets/images/kalikkalam_logo_crest_1795448872913.jpg'];
    if (crestDataUri) {
      html = html.replace(
        /<link\s+rel=["']icon["'][^>]*>/i,
        () => `<link rel="icon" type="image/jpeg" href="${crestDataUri}" />`,
      );
    }
    html = removeTagBySubstring(html, /<meta\s+property=["']og:image["'][^>]*>\s*/i);
    html = removeTagBySubstring(
      html,
      /<script\s+[^>]*src=["']\.\/bundle\.js["'][^>]*><\/script>\s*/i,
    );
    html = removeTagBySubstring(
      html,
      /<link\s+[^>]*href=["']\.\/bundle\.css["'][^>]*>\s*/i,
    );

    // Inline CSS safely into <head>
    if (rawCss) {
      const safeCss = rawCss.replace(/<\/style>/gi, '<\\/style>');
      const headCloseIdx = html.lastIndexOf('</head>');
      if (headCloseIdx !== -1) {
        html = `${html.slice(0, headCloseIdx)}<style>\n${safeCss}\n</style>\n${html.slice(headCloseIdx)}`;
      }
    }

    // Escape closing script tags inside bundled JS without touching '$' sequences
    const safeJs = rawJs.replace(/<\/script>/gi, '<\\/script>');
    const safeAssetsJson = JSON.stringify(assetMap).replace(/<\/script>/gi, '<\\/script>');

    const bootScript = [
      '<script>',
      'window.__KALIKKALAM_STANDALONE__ = true;',
      `window.__KALIKKALAM_ONLINE_URL__ = ${ONLINE_URL_TOKEN};`,
      `window.__KALIKKALAM_ASSETS__ = ${safeAssetsJson};`,
      '</script>',
      '<script>',
      safeJs,
      '</script>',
    ].join('\n');

    const bodyCloseIdx = html.lastIndexOf('</body>');
    if (bodyCloseIdx !== -1) {
      html = `${html.slice(0, bodyCloseIdx)}${bootScript}\n${html.slice(bodyCloseIdx)}`;
    } else {
      html += `\n${bootScript}`;
    }

    return html;
  } finally {
    try {
      fs.rmSync(outDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup failure in temp directory
    }
  }
}

export async function buildStandaloneHtml(rootDir: string, onlineUrl: string): Promise<string> {
  if (!cachedTemplateHtml) {
    if (!pendingTemplateBuild) {
      pendingTemplateBuild = compileStandaloneTemplate(rootDir)
        .then((html) => {
          cachedTemplateHtml = html;
          return html;
        })
        .finally(() => {
          pendingTemplateBuild = null;
        });
    }
    await pendingTemplateBuild;
  }

  const template = cachedTemplateHtml!;
  const safeOrigin = JSON.stringify(onlineUrl || '');
  return template.split(ONLINE_URL_TOKEN).join(safeOrigin);
}
