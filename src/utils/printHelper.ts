/**
 * Cross-platform print & printable-HTML download helpers.
 * Handles desktop browsers as well as sandboxed iframes / mobile iOS Safari
 * where window.print() may be silently blocked by the host frame.
 */

export function triggerNativePrint(onLikelyBlocked?: () => void): void {
  let printEventFired = false;

  const handleBeforePrint = () => {
    printEventFired = true;
  };

  window.addEventListener('beforeprint', handleBeforePrint, { once: true });

  try {
    window.print();
  } catch {
    window.removeEventListener('beforeprint', handleBeforePrint);
    onLikelyBlocked?.();
    return;
  }

  window.setTimeout(() => {
    window.removeEventListener('beforeprint', handleBeforePrint);
    if (!printEventFired) {
      onLikelyBlocked?.();
    }
  }, 450);
}

function collectDocumentStyles(): { links: string[]; cssText: string } {
  const links: string[] = [];
  const cssChunks: string[] = [];

  for (const sheet of Array.from(document.styleSheets)) {
    try {
      const rules = sheet.cssRules;
      if (rules) {
        const text = Array.from(rules)
          .map((rule) => rule.cssText)
          .join('\n');
        if (text) cssChunks.push(text);
        continue;
      }
    } catch {
      // Cross-origin stylesheet (e.g. Google Fonts) -> keep <link>
    }

    if (sheet.href) {
      links.push(sheet.href);
    }
  }

  return { links, cssText: cssChunks.join('\n') };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isSafeStandaloneAssetUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/')) return true;
  if (/^data:image\/(jpeg|jpg|png|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function downloadPrintableElement(
  element: HTMLElement | null,
  options: {
    title: string;
    filename: string;
    pageSize?: 'A4' | '80mm';
    orientation?: 'portrait' | 'landscape';
  }
): boolean {
  if (!element) return false;

  const clone = element.cloneNode(true) as HTMLElement;
  clone.querySelectorAll('.no-print, .silk-khit-trim, script, iframe, object, embed').forEach((node) => node.remove());

  clone.querySelectorAll('*').forEach((node) => {
    for (const attr of Array.from(node.attributes)) {
      if (attr.name.toLowerCase().startsWith('on')) {
        node.removeAttribute(attr.name);
      }
    }
  });

  clone.querySelectorAll('a').forEach((anchor) => {
    const href = anchor.getAttribute('href') || '';
    if (href && !isSafeStandaloneAssetUrl(href)) {
      anchor.removeAttribute('href');
    }
  });

  // Resolve relative image URLs so the standalone HTML resolves assets from the app origin
  const origin = window.location.origin;
  clone.querySelectorAll('img').forEach((img) => {
    const rawSrc = img.getAttribute('src');
    if (!rawSrc) return;
    if (rawSrc.startsWith('/')) {
      img.setAttribute('src', `${origin}${rawSrc}`);
    } else if (!isSafeStandaloneAssetUrl(rawSrc)) {
      img.removeAttribute('src');
    }
  });

  const { links, cssText } = collectDocumentStyles();
  const safeCssText = cssText.replace(/<\/style/gi, '<\\/style');
  const isThermal = options.pageSize === '80mm';
  const isLandscape = !isThermal && options.orientation === 'landscape';
  const pageRule = isThermal
    ? '@page { size: 80mm auto; margin: 4mm; }'
    : isLandscape
    ? '@page { size: A4 landscape; margin: 7mm; }'
    : '@page { size: A4 portrait; margin: 10mm; }';
  const wrapWidth = isThermal ? '340px' : isLandscape ? '1140px' : '820px';

  const linkTags = links
    .map((href) => `<link rel="stylesheet" href="${escapeHtml(href)}" />`)
    .join('\n  ');

  const html = `<!doctype html>
<html lang="th">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(options.title)}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Prompt:wght@300;400;500;600;700&family=Sarabun:wght@400;500;600;700&display=swap" rel="stylesheet" />
  ${linkTags}
  <style>
${safeCssText}
${pageRule}
html, body, h1, h2, h3, h4, h5, h6, button, input, select, textarea, th, td, code, pre, svg, text, tspan {
  font-family: "Prompt", system-ui, sans-serif;
}
html, body {
  background: #ffffff !important;
  background-image: none !important;
  margin: 0;
  padding: 16px 12px 32px;
}
.standalone-toolbar {
  max-width: ${wrapWidth};
  margin: 0 auto 14px;
  background: #1B365D;
  color: #ffffff;
  border-radius: 10px;
  padding: 10px 14px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  font-size: 13px;
}
.standalone-toolbar button {
  background: #D49B27;
  color: #1c1917;
  border: none;
  border-radius: 8px;
  padding: 8px 14px;
  font-weight: 600;
  font-family: inherit;
  font-size: 13px;
  cursor: pointer;
  white-space: nowrap;
}
.standalone-sheet-wrap {
  max-width: ${wrapWidth};
  margin: 0 auto;
  background: #ffffff !important;
  box-shadow: none !important;
}
.print-only-inline {
  display: inline !important;
}
.print-only-block {
  display: block !important;
}
.official-doc,
.official-doc * {
  font-family: "TH Sarabun New", "TH SarabunPSK", "Sarabun", system-ui, sans-serif !important;
}
.official-doc,
.official-doc > div {
  border: none !important;
  border-radius: 0 !important;
  box-shadow: none !important;
  background: #ffffff !important;
  color: #000000 !important;
}
.official-doc h2 {
  font-size: 22px !important;
  line-height: 1.3 !important;
}
.official-doc h3 {
  font-size: 20px !important;
  line-height: 1.3 !important;
}
.official-doc h4 {
  font-size: 17px !important;
}
.official-doc p,
.official-doc li {
  font-size: 15px !important;
  line-height: 1.45 !important;
}
.official-doc * {
  color: #000000 !important;
  box-shadow: none !important;
}
.official-doc table {
  border-collapse: collapse !important;
  border: 1px solid #000000 !important;
  background: #ffffff !important;
}
.official-doc thead,
.official-doc tbody,
.official-doc tfoot,
.official-doc tr {
  background: #ffffff !important;
}
.official-doc th,
.official-doc td {
  border: 1px solid #000000 !important;
  background: #ffffff !important;
  color: #000000 !important;
}
.official-doc section,
.official-doc .border-b,
.official-doc .border-t {
  border-color: #000000 !important;
}
.official-doc .rounded,
.official-doc .rounded-lg,
.official-doc .rounded-xl,
.official-doc .rounded-2xl {
  border-radius: 0 !important;
}
.official-doc .overflow-x-auto {
  overflow: visible !important;
}
.official-doc .print-table-fit {
  min-width: 0 !important;
  width: 100% !important;
  font-size: ${isLandscape ? '12px' : '14px'} !important;
  line-height: 1.3 !important;
}
.official-doc .print-table-fit th,
.official-doc .print-table-fit td {
  padding: ${isLandscape ? '3px 3px' : '4px 6px'} !important;
}
@media print {
  .no-print, .silk-khit-trim, .standalone-toolbar { display: none !important; }
  .print-only-inline { display: inline !important; }
  .print-only-block { display: block !important; }
  html, body { background: #ffffff !important; background-image: none !important; padding: 0 !important; margin: 0 !important; }
  .standalone-sheet-wrap { max-width: none !important; margin: 0 !important; box-shadow: none !important; background: #ffffff !important; }
  .print-a4, .print-a4-landscape { max-width: none !important; width: 100% !important; padding: 0 !important; border: none !important; border-radius: 0 !important; box-shadow: none !important; background: #ffffff !important; }
  .official-doc, .official-doc > div { padding-left: 0 !important; padding-right: 0 !important; padding-top: 0 !important; background: #ffffff !important; }
  .print-table-fit { min-width: 0 !important; width: 100% !important; table-layout: auto !important; font-size: ${isLandscape ? '12px' : '14px'} !important; }
  .print-table-fit th, .print-table-fit td { padding: ${isLandscape ? '3px 3px' : '4px 6px'} !important; }
  .print-page-break { break-before: page; page-break-before: always; }
  .overflow-x-auto { overflow: visible !important; }
  * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
}
  </style>
</head>
<body>
  <div class="standalone-toolbar no-print">
    <span>${escapeHtml(options.title)}</span>
    <button type="button" onclick="window.print()">สั่งพิมพ์ / บันทึกเป็น PDF</button>
  </div>
  <div class="standalone-sheet-wrap">
    ${clone.outerHTML}
  </div>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = options.filename.endsWith('.html')
    ? options.filename
    : `${options.filename}.html`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
  return true;
}
