import html2canvas from 'html2canvas-pro';
import { jsPDF } from 'jspdf';
import { PDFDocument } from 'pdf-lib';

export function escapePdfHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function renderMarkupToPdf(innerHtml: string): Promise<jsPDF> {
  const container = document.createElement('div');
  container.setAttribute('aria-hidden', 'true');
  container.style.position = 'fixed';
  container.style.left = '-10000px';
  container.style.top = '0';
  container.style.width = '794px';
  container.style.backgroundColor = '#ffffff';
  container.style.color = '#0f172a';
  container.style.padding = '36px 42px';
  container.style.boxSizing = 'border-box';
  container.style.fontFamily =
    '"DM Sans", "Noto Sans Ethiopic", system-ui, -apple-system, sans-serif';
  container.style.zIndex = '-1';
  container.innerHTML = innerHtml;

  document.body.appendChild(container);

  try {
    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
    );

    const explicitPages = Array.from(
      container.querySelectorAll<HTMLElement>('[data-pdf-page]')
    );

    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
      compress: true,
    });

    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const marginMm = 10;
    const printableWidth = pageWidth - marginMm * 2;
    const printableHeight = pageHeight - marginMm * 2;

    if (explicitPages.length > 0) {
      for (let i = 0; i < explicitPages.length; i += 1) {
        const pageEl = explicitPages[i];
        const canvas = await html2canvas(pageEl, {
          scale: 2,
          backgroundColor: '#ffffff',
          useCORS: true,
          logging: false,
          windowWidth: 794,
        });
        if (i > 0) {
          pdf.addPage();
        }
        const imgData = canvas.toDataURL('image/png');
        const ratio = canvas.height / canvas.width;
        let renderWidth = printableWidth;
        let renderHeight = renderWidth * ratio;
        if (renderHeight > printableHeight) {
          renderHeight = printableHeight;
          renderWidth = renderHeight / ratio;
        }
        const offsetX = marginMm + (printableWidth - renderWidth) / 2;
        pdf.addImage(imgData, 'PNG', offsetX, marginMm, renderWidth, renderHeight);
      }
      return pdf;
    }

    const canvas = await html2canvas(container, {
      scale: 2,
      backgroundColor: '#ffffff',
      useCORS: true,
      logging: false,
      windowWidth: 794,
    });

    const imgWidthMm = printableWidth;
    const totalImgHeightMm = (canvas.height * imgWidthMm) / canvas.width;

    if (totalImgHeightMm <= printableHeight) {
      const imgData = canvas.toDataURL('image/png');
      pdf.addImage(imgData, 'PNG', marginMm, marginMm, imgWidthMm, totalImgHeightMm);
    } else {
      const pageCanvasHeightPx = Math.floor(
        (printableHeight * canvas.width) / imgWidthMm
      );
      let renderedPx = 0;
      let pageIndex = 0;

      while (renderedPx < canvas.height) {
        const sliceHeightPx = Math.min(
          pageCanvasHeightPx,
          canvas.height - renderedPx
        );
        const pageCanvas = document.createElement('canvas');
        pageCanvas.width = canvas.width;
        pageCanvas.height = sliceHeightPx;
        const ctx = pageCanvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
          ctx.drawImage(
            canvas,
            0,
            renderedPx,
            canvas.width,
            sliceHeightPx,
            0,
            0,
            canvas.width,
            sliceHeightPx
          );
        }
        const sliceHeightMm = (sliceHeightPx * imgWidthMm) / canvas.width;
        if (pageIndex > 0) {
          pdf.addPage();
        }
        pdf.addImage(
          pageCanvas.toDataURL('image/png'),
          'PNG',
          marginMm,
          marginMm,
          imgWidthMm,
          sliceHeightMm
        );
        renderedPx += sliceHeightPx;
        pageIndex += 1;
      }
    }

    return pdf;
  } finally {
    if (container.parentNode) {
      container.parentNode.removeChild(container);
    }
  }
}

function decodeDataUrlBytes(dataUrl: string): Uint8Array {
  const commaIdx = dataUrl.indexOf(',');
  const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function convertImageDataUrlToPngBytes(dataUrl: string): Promise<Uint8Array> {
  return new Promise<Uint8Array>((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth || img.width || 800;
      canvas.height = img.naturalHeight || img.height || 1000;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas context unavailable'));
        return;
      }
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0);
      const pngUrl = canvas.toDataURL('image/png');
      resolve(decodeDataUrlBytes(pngUrl));
    };
    img.onerror = () => reject(new Error('Failed to decode attachment image'));
    img.src = dataUrl;
  });
}

async function renderMarkupWithAttachmentPdf(
  innerHtml: string,
  attachmentFile?: {
    name: string;
    size: number;
    mimeType: string;
    dataUrl: string;
  }
): Promise<Uint8Array> {
  const basePdf = await renderMarkupToPdf(innerHtml);
  const baseBytes = new Uint8Array(basePdf.output('arraybuffer'));
  if (!attachmentFile?.dataUrl) {
    return baseBytes;
  }

  const mergedDoc = await PDFDocument.load(baseBytes);

  if (
    attachmentFile.mimeType === 'application/pdf' ||
    attachmentFile.dataUrl.startsWith('data:application/pdf')
  ) {
    const attachBytes = decodeDataUrlBytes(attachmentFile.dataUrl);
    const attachDoc = await PDFDocument.load(attachBytes, {
      ignoreEncryption: true,
    });
    const copiedPages = await mergedDoc.copyPages(
      attachDoc,
      attachDoc.getPageIndices()
    );
    copiedPages.forEach((p) => mergedDoc.addPage(p));
  } else if (
    attachmentFile.mimeType === 'image/png' ||
    attachmentFile.dataUrl.startsWith('data:image/png') ||
    attachmentFile.mimeType === 'image/jpeg' ||
    attachmentFile.dataUrl.startsWith('data:image/jpeg') ||
    attachmentFile.dataUrl.startsWith('data:image/jpg') ||
    attachmentFile.mimeType === 'image/webp' ||
    attachmentFile.dataUrl.startsWith('data:image/webp')
  ) {
    const isPng =
      attachmentFile.mimeType === 'image/png' ||
      attachmentFile.dataUrl.startsWith('data:image/png');
    const isWebp =
      attachmentFile.mimeType === 'image/webp' ||
      attachmentFile.dataUrl.startsWith('data:image/webp');
    const embedded = isWebp
      ? await mergedDoc.embedPng(
          await convertImageDataUrlToPngBytes(attachmentFile.dataUrl)
        )
      : isPng
      ? await mergedDoc.embedPng(decodeDataUrlBytes(attachmentFile.dataUrl))
      : await mergedDoc.embedJpg(decodeDataUrlBytes(attachmentFile.dataUrl));
    const page = mergedDoc.addPage([595.28, 841.89]); // A4 points
    const margin = 28;
    const maxW = 595.28 - margin * 2;
    const maxH = 841.89 - margin * 2;
    const scale = Math.min(maxW / embedded.width, maxH / embedded.height);
    const w = embedded.width * scale;
    const h = embedded.height * scale;
    page.drawImage(embedded, {
      x: (595.28 - w) / 2,
      y: 841.89 - margin - h,
      width: w,
      height: h,
    });
  }

  return mergedDoc.save();
}

export async function downloadMarkupAsPdf(
  innerHtml: string,
  fileName: string
): Promise<void> {
  const pdf = await renderMarkupToPdf(innerHtml);
  const safeFileName = fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`;
  pdf.save(safeFileName);
}

export async function createMarkupPdfBlobUrl(
  innerHtml: string
): Promise<string> {
  const pdf = await renderMarkupToPdf(innerHtml);
  const blob = pdf.output('blob');
  return URL.createObjectURL(blob);
}

export async function downloadMarkupWithAttachmentAsPdf(
  innerHtml: string,
  fileName: string,
  attachmentFile?: {
    name: string;
    size: number;
    mimeType: string;
    dataUrl: string;
  }
): Promise<void> {
  const bytes = await renderMarkupWithAttachmentPdf(innerHtml, attachmentFile);
  const blob = new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const safeFileName = fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`;
  const a = document.createElement('a');
  a.href = url;
  a.download = safeFileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function createMarkupWithAttachmentPdfBlobUrl(
  innerHtml: string,
  attachmentFile?: {
    name: string;
    size: number;
    mimeType: string;
    dataUrl: string;
  }
): Promise<string> {
  const bytes = await renderMarkupWithAttachmentPdf(innerHtml, attachmentFile);
  const blob = new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
  return URL.createObjectURL(blob);
}
