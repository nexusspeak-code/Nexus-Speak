import { SUPPORTED_LANGUAGES, TranscriptionRecord } from '../types';

export interface PdfExportOptions {
  reportTitle?: string;
  filename?: string;
  openShareOnAndroid?: boolean;
}

const A4_WIDTH_PX = 794;
const A4_MAX_CONTENT_PX = 995;

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getLangLabel(code?: string): string {
  if (!code) return '';
  const found = SUPPORTED_LANGUAGES.find((l) => l.code === code);
  return found ? `${found.name} (${found.nativeName})` : code;
}

function uint8ToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function textToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  return uint8ToBase64(bytes);
}

function deliverFile(
  filename: string,
  mimeType: string,
  payload: Uint8Array | string,
  openShareOnAndroid = false
): 'android' | 'web' {
  const androidExport = (window as any).AndroidExportBridge;
  if (androidExport && typeof androidExport.saveFile === 'function') {
    const base64 = typeof payload === 'string' ? textToBase64(payload) : uint8ToBase64(payload);
    androidExport.saveFile(filename, mimeType, base64, openShareOnAndroid);
    return 'android';
  }

  const blob =
    typeof payload === 'string'
      ? new Blob([payload], { type: `${mimeType};charset=utf-8` })
      : new Blob([payload.slice().buffer], { type: mimeType });

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
  return 'web';
}

export function exportRecordsAsJSON(records: TranscriptionRecord[]): 'android' | 'web' {
  const jsonText = JSON.stringify(records, null, 2);
  return deliverFile(`nexus_speak_history_${Date.now()}.json`, 'application/json', jsonText, false);
}

export function exportRecordsAsTXT(records: TranscriptionRecord[]): 'android' | 'web' {
  const content = records
    .map(
      (r, i) =>
        `[#${i + 1}] ${r.title} (${new Date(r.createdAt).toLocaleString()})\nMode: ${r.mode} | Language: ${
          r.sourceLanguage
        }${r.targetLanguage ? ` -> ${r.targetLanguage}` : ''}\n---\n${r.output || r.transcript}\n\n`
    )
    .join('========================================\n\n');

  return deliverFile(`nexus_speak_transcripts_${Date.now()}.txt`, 'text/plain', content, false);
}

function buildHeaderNode(title: string, recordCount: number): HTMLElement {
  const header = document.createElement('div');
  header.style.cssText = [
    'background: linear-gradient(135deg, #4f46e5 0%, #7c3aed 55%, #db2777 100%)',
    'color: #ffffff',
    'border-radius: 12px',
    'padding: 18px 22px',
    'margin-bottom: 16px',
    'display: flex',
    'justify-content: space-between',
    'align-items: center',
    'gap: 16px',
  ].join(';');

  const safeTitle = escapeHtml(title);
  const generatedAt = escapeHtml(new Date().toLocaleString());
  header.innerHTML = `
    <div>
      <div style="font-size: 20px; font-weight: 800; letter-spacing: -0.02em; margin-bottom: 4px;">${safeTitle}</div>
      <div style="font-size: 12px; opacity: 0.92;">Generated via Nexus Speak AI Voice &amp; Translation Studio</div>
    </div>
    <div style="text-align: right; font-size: 11px; opacity: 0.95; white-space: nowrap;">
      <div style="font-weight: 700;">${recordCount} ${recordCount === 1 ? 'Record' : 'Records'}</div>
      <div>${generatedAt}</div>
    </div>
  `;
  return header;
}

function buildRecordCardNode(record: TranscriptionRecord, index: number, total: number): HTMLElement {
  const card = document.createElement('div');
  card.style.cssText = [
    'border: 1px solid #cbd5e1',
    'border-radius: 10px',
    'background: #ffffff',
    'padding: 14px 16px',
    'margin-bottom: 12px',
    'box-shadow: 0 1px 3px rgba(15, 23, 42, 0.05)',
  ].join(';');

  const srcLabel = getLangLabel(record.sourceLanguage);
  const tgtLabel = getLangLabel(record.targetLanguage);
  const langFlow = tgtLabel ? `${srcLabel} -> ${tgtLabel}` : srcLabel;
  const outputText = (record.output || record.transcript || '').trim();
  const hasSeparateOriginal =
    Boolean(record.transcript) && record.transcript.trim() !== outputText && record.transcript.trim().length > 0;

  const badgeText = record.mode ? record.mode.toUpperCase() : 'TRANSCRIPT';
  const badgeColor =
    record.mode === 'translate'
      ? 'background:#dcfce7;color:#166534;border:1px solid #86efac;'
      : record.mode === 'rewrite'
      ? 'background:#fae8ff;color:#86198f;border:1px solid #f0abfc;'
      : 'background:#e0e7ff;color:#3730a3;border:1px solid #a5b4fc;';

  card.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;margin-bottom:8px;padding-bottom:8px;border-bottom:1px solid #e2e8f0;">
      <div style="min-width:0;">
        <div style="font-size:13.5px;font-weight:700;color:#0f172a;margin-bottom:3px;word-break:break-word;">
          ${total > 1 ? `#${index + 1} — ` : ''}${escapeHtml(record.title || 'Voice Transcript')}
        </div>
        <div style="font-size:11px;color:#475569;">
          ${escapeHtml(new Date(record.createdAt).toLocaleString())}${langFlow ? ` &bull; ${escapeHtml(langFlow)}` : ''}${
            record.tone ? ` &bull; Tone: ${escapeHtml(record.tone)}` : ''
          }
        </div>
      </div>
      <span style="display:inline-block;padding:3px 8px;border-radius:999px;font-size:10px;font-weight:700;white-space:nowrap;${badgeColor}">
        ${escapeHtml(badgeText)}
      </span>
    </div>
    <div style="font-size:13.5px;line-height:1.65;color:#0f172a;white-space:pre-wrap;word-break:break-word;">${escapeHtml(
      outputText
    )}</div>
    ${
      hasSeparateOriginal
        ? `<div style="margin-top:10px;padding:10px 12px;border-radius:8px;background:#f8fafc;border:1px solid #e2e8f0;">
             <div style="font-size:10px;font-weight:700;color:#64748b;text-transform:uppercase;margin-bottom:4px;">Original Spoken Input (${escapeHtml(
               srcLabel
             )})</div>
             <div style="font-size:12px;line-height:1.55;color:#334155;white-space:pre-wrap;word-break:break-word;">${escapeHtml(
               record.transcript.trim()
             )}</div>
           </div>`
        : ''
    }
  `;
  return card;
}

function createPageContainer(): HTMLElement {
  const page = document.createElement('div');
  page.style.cssText = [
    `width: ${A4_WIDTH_PX}px`,
    'min-height: 1122px',
    'padding: 36px 36px 42px 36px',
    'background: #ffffff',
    'color: #0f172a',
    'box-sizing: border-box',
    'font-family: "Noto Sans Tamil", "Nirmala UI", "Latha", "Segoe UI", system-ui, -apple-system, sans-serif',
    'display: flex',
    'flex-direction: column',
  ].join(';');
  return page;
}

function appendPageFooter(pageEl: HTMLElement, pageNum: number, totalPages: number): void {
  const footer = document.createElement('div');
  footer.style.cssText =
    'margin-top: auto; padding-top: 12px; border-top: 1px solid #e2e8f0; display: flex; justify-content: space-between; font-size: 10px; color: #64748b;';
  footer.innerHTML = `<span>Nexus Speak &bull; Multilingual Voice &amp; AI Studio</span><span>Page ${pageNum} of ${totalPages}</span>`;
  pageEl.appendChild(footer);
}

/**
 * Renders transcript records into crisp A4 pages via browser font shaping (preserving Tamil/Indic scripts)
 * and downloads or shares as a .pdf on both Web and Android APK.
 */
export async function exportRecordsAsPDF(
  records: TranscriptionRecord[],
  options: PdfExportOptions = {}
): Promise<'android' | 'web'> {
  if (!records || records.length === 0) {
    throw new Error('No records available to export.');
  }

  const [{ jsPDF }, html2canvasModule] = await Promise.all([
    import('jspdf'),
    import('html2canvas'),
  ]);
  const html2canvas = html2canvasModule.default;

  const stage = document.createElement('div');
  stage.style.cssText = [
    'position: fixed',
    'left: -12000px',
    'top: 0',
    `width: ${A4_WIDTH_PX}px`,
    'z-index: -1',
    'pointer-events: none',
    'background: #ffffff',
    'font-family: "Noto Sans Tamil", "Nirmala UI", "Latha", "Segoe UI", system-ui, -apple-system, sans-serif',
  ].join(';');
  document.body.appendChild(stage);

  try {
    const title = options.reportTitle || (records.length === 1 ? records[0].title || 'Nexus Speak Transcript' : 'Nexus Speak Transcripts Report');
    const measureBox = document.createElement('div');
    measureBox.style.cssText = `width: ${A4_WIDTH_PX - 72}px; padding: 0;`;
    stage.appendChild(measureBox);

    const headerNode = buildHeaderNode(title, records.length);
    measureBox.appendChild(headerNode);
    const headerHeight = headerNode.offsetHeight + 16;

    const cardNodes = records.map((rec, idx) => {
      const node = buildRecordCardNode(rec, idx, records.length);
      measureBox.appendChild(node);
      return node;
    });

    // Group measured cards onto discrete A4 pages so lines are never clipped across page breaks
    const pageGroups: { includeHeader: boolean; cards: HTMLElement[] }[] = [];
    let currentGroup: { includeHeader: boolean; cards: HTMLElement[] } = { includeHeader: true, cards: [] };
    let usedHeight = headerHeight;

    for (const card of cardNodes) {
      const cardHeight = card.offsetHeight + 12;
      if (currentGroup.cards.length > 0 && usedHeight + cardHeight > A4_MAX_CONTENT_PX) {
        pageGroups.push(currentGroup);
        currentGroup = { includeHeader: false, cards: [card] };
        usedHeight = cardHeight;
      } else {
        currentGroup.cards.push(card);
        usedHeight += cardHeight;
      }
    }
    if (currentGroup.cards.length > 0 || pageGroups.length === 0) {
      pageGroups.push(currentGroup);
    }

    measureBox.remove();

    const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
    const pdfWidthMm = pdf.internal.pageSize.getWidth();
    const pdfHeightMm = pdf.internal.pageSize.getHeight();
    let pdfPageStarted = false;

    for (let i = 0; i < pageGroups.length; i++) {
      const group = pageGroups[i];
      const pageEl = createPageContainer();
      if (group.includeHeader) {
        pageEl.appendChild(headerNode);
      }
      for (const card of group.cards) {
        pageEl.appendChild(card);
      }
      appendPageFooter(pageEl, i + 1, pageGroups.length);
      stage.appendChild(pageEl);

      const canvas = await html2canvas(pageEl, {
        scale: 2,
        backgroundColor: '#ffffff',
        useCORS: true,
        logging: false,
      });

      const imgData = canvas.toDataURL('image/png');
      const renderedHeightMm = (canvas.height * pdfWidthMm) / canvas.width;

      // Handle extraordinarily long single-record text cleanly across PDF pages if needed
      let heightLeft = renderedHeightMm;
      let yOffset = 0;
      if (pdfPageStarted) {
        pdf.addPage();
      }
      pdf.addImage(imgData, 'PNG', 0, yOffset, pdfWidthMm, renderedHeightMm, undefined, 'FAST');
      pdfPageStarted = true;
      heightLeft -= pdfHeightMm;

      while (heightLeft > 2) {
        yOffset -= pdfHeightMm;
        pdf.addPage();
        pdf.addImage(imgData, 'PNG', 0, yOffset, pdfWidthMm, renderedHeightMm, undefined, 'FAST');
        heightLeft -= pdfHeightMm;
      }

      pageEl.remove();
    }

    const pdfBytes = new Uint8Array(pdf.output('arraybuffer'));
    const filename =
      options.filename ||
      `nexus_speak_${records.length === 1 ? 'note' : 'transcripts'}_${Date.now()}.pdf`;

    return deliverFile(filename, 'application/pdf', pdfBytes, Boolean(options.openShareOnAndroid));
  } finally {
    stage.remove();
  }
}

export async function exportTextAsPDF(
  text: string,
  title = 'Nexus Speak Output',
  openShareOnAndroid = false
): Promise<'android' | 'web'> {
  const syntheticRecord: TranscriptionRecord = {
    id: `export-${Date.now()}`,
    userId: 'local',
    mode: 'transcribe',
    sourceLanguage: 'ta-IN',
    transcript: text,
    output: text,
    audioSeconds: 0,
    createdAt: new Date().toISOString(),
    isFavourite: false,
    title,
  };
  return exportRecordsAsPDF([syntheticRecord], {
    reportTitle: title,
    filename: `nexus_speak_note_${Date.now()}.pdf`,
    openShareOnAndroid,
  });
}
