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
    .replace(/"/g, '&quot;');
}

export function downloadPrintableElement(
  element: HTMLElement | null,
  options: {
    title: string;
    filename: string;
    pageSize?: 'A4' | '80mm';
  }
): boolean {
  if (!element) return false;

  const clone = element.cloneNode(true) as HTMLElement;
  clone.querySelectorAll('.no-print').forEach((node) => node.remove());

  // Resolve relative image URLs so the standalone HTML resolves assets from the app origin
  const origin = window.location.origin;
  clone.querySelectorAll('img').forEach((img) => {
    const rawSrc = img.getAttribute('src');
    if (rawSrc && rawSrc.startsWith('/')) {
      img.setAttribute('src', `${origin}${rawSrc}`);
    }
  });

  const { links, cssText } = collectDocumentStyles();
  const isThermal = options.pageSize === '80mm';
  const pageRule = isThermal
    ? '@page { size: 80mm auto; margin: 4mm; }'
    : '@page { size: A4 portrait; margin: 10mm; }';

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
  <link href="https://fonts.googleapis.com/css2?family=Prompt:wght@300;400;500;600;700&display=swap" rel="stylesheet" />
  ${linkTags}
  <style>
${cssText}
${pageRule}
html, body, h1, h2, h3, h4, h5, h6, button, input, select, textarea, th, td, code, pre, svg, text, tspan {
  font-family: "Prompt", system-ui, sans-serif;
}
body {
  background: #f5f2eb;
  margin: 0;
  padding: 20px 12px 40px;
}
.standalone-toolbar {
  max-width: ${isThermal ? '340px' : '820px'};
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
  max-width: ${isThermal ? '340px' : '820px'};
  margin: 0 auto;
}
@media print {
  .no-print, .standalone-toolbar { display: none !important; }
  body { background: #ffffff !important; padding: 0 !important; margin: 0 !important; }
  .standalone-sheet-wrap { max-width: none !important; margin: 0 !important; }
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
