/* Mehnty - one request as a PDF, for the admin.
   Every page is drawn on a canvas with the app's own fonts (so Arabic shapes and
   joins correctly), then embedded in the PDF as a full page image. */

import { jsPDF } from 'jspdf';
import * as S from './store';
import * as P from './photos';
import { t, catLabel, urgLabel, statusLabel, getLang } from './i18n';

const W = 1240;
const H = 1754;
const M = 78;
const AR = /[\u0600-\u06FF]/;

type Ctx = CanvasRenderingContext2D;

interface Sheet {
  canvas: HTMLCanvasElement;
  ctx: Ctx;
  y: number;
}

interface Doc {
  pages: string[];
  sheet: Sheet;
}

function newSheet(): Sheet {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);
  return { canvas, ctx, y: M };
}

function isArabic(s: string): boolean {
  return AR.test(s || '');
}

function wrapText(ctx: Ctx, text: string, maxWidth: number): string[] {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  if (!words.length) return [''];
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const test = line ? line + ' ' + word : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function nextPage(doc: Doc): void {
  doc.pages.push(doc.sheet.canvas.toDataURL('image/jpeg', 0.92));
  doc.sheet = newSheet();
}

function need(doc: Doc, height: number): void {
  if (doc.sheet.y + height > H - M - 30) nextPage(doc);
}

function setFont(ctx: Ctx, size: number, weight: number): void {
  ctx.font = weight + ' ' + size + 'px "Noto Sans Arabic", "Noto Sans", Arial, sans-serif';
}

function drawLine(ctx: Ctx, text: string, x: number, y: number, size: number, weight: number, color: string): void {
  setFont(ctx, size, weight);
  ctx.fillStyle = color;
  const rtl = isArabic(text);
  ctx.direction = rtl ? 'rtl' : 'ltr';
  ctx.textAlign = rtl ? 'right' : 'left';
  ctx.fillText(text, rtl ? W - x : x, y);
  ctx.direction = 'ltr';
  ctx.textAlign = 'left';
}

function field(doc: Doc, label: string, value: string): void {
  const ctx = doc.sheet.ctx;
  setFont(ctx, 24, 600);
  const lines = wrapText(ctx, value || '-', W - M * 2);
  need(doc, 40 + lines.length * 38);
  drawLine(ctx, label, M, doc.sheet.y, 24, 600, '#6b7280');
  doc.sheet.y += 40;
  for (const line of lines) {
    drawLine(ctx, line, M, doc.sheet.y, 30, 400, '#111827');
    doc.sheet.y += 38;
  }
  doc.sheet.y += 16;
}

function heading(doc: Doc, text: string, keepWith = 0): void {
  /* keepWith: height of the block that follows, so a heading never sits alone at
     the bottom of a page while its photos move to the next one. */
  need(doc, 90 + keepWith);
  doc.sheet.y += 18;
  drawLine(doc.sheet.ctx, text, M, doc.sheet.y, 30, 700, '#111827');
  doc.sheet.y += 26;
  doc.sheet.ctx.fillStyle = '#e5e7eb';
  doc.sheet.ctx.fillRect(M, doc.sheet.y, W - M * 2, 2);
  doc.sheet.y += 26;
}

async function loadImage(src: string): Promise<HTMLImageElement | null> {
  try {
    let dataUrl = src;
    if (!src.startsWith('data:')) {
      const res = await fetch(src);
      const blob = await res.blob();
      dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('read'));
        reader.readAsDataURL(blob);
      });
    }
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('decode'));
      img.src = dataUrl;
    });
    return img;
  } catch (e) {
    return null;
  }
}

function photoGrid(doc: Doc, photos: HTMLImageElement[], caption: string): void {
  const gap = 36;
  const cellW = (W - M * 2 - gap) / 2;
  const cellH = 380;
  let col = 0;
  for (const img of photos) {
    if (col === 0) need(doc, cellH + 70);
    const ctx = doc.sheet.ctx;
    const x = M + col * (cellW + gap);
    const y = doc.sheet.y;
    ctx.fillStyle = '#f3f4f6';
    ctx.fillRect(x, y, cellW, cellH);
    const scale = Math.min(cellW / img.width, cellH / img.height);
    const w = img.width * scale;
    const h = img.height * scale;
    ctx.drawImage(img, x + (cellW - w) / 2, y + (cellH - h) / 2, w, h);
    setFont(ctx, 22, 500);
    ctx.fillStyle = '#6b7280';
    ctx.fillText(caption, x, y + cellH + 26);
    if (col === 1) {
      doc.sheet.y = y + cellH + 56;
      col = 0;
    } else {
      col = 1;
    }
  }
  if (col === 1) {
    doc.sheet.y += cellH + 56;
  }
}

function footer(doc: Doc): void {
  const total = doc.pages.length + 1;
  const stamp = S.fmtDate(new Date().toISOString(), getLang());
  const ctx = doc.sheet.ctx;
  setFont(ctx, 22, 500);
  ctx.fillStyle = '#9ca3af';
  ctx.textAlign = 'left';
  ctx.fillText('Mehnty · ' + stamp, M, H - 46);
  ctx.textAlign = 'right';
  ctx.fillText(String(total), W - M, H - 46);
  ctx.textAlign = 'left';
}

/* Build and download the PDF for one request. */
export async function downloadRequestPdf(r: S.Req): Promise<void> {
  if (typeof document === 'undefined') return;
  try {
    const anyDoc = document as Document & { fonts?: { ready?: Promise<unknown> } };
    if (anyDoc.fonts && anyDoc.fonts.ready) await anyDoc.fonts.ready;
  } catch (e) {
    /* fonts are optional */
  }

  const doc: Doc = { pages: [], sheet: newSheet() };
  const lang = getLang();

  drawLine(doc.sheet.ctx, 'Mehnty', M, M + 30, 40, 800, '#111827');
  drawLine(doc.sheet.ctx, t('Request report', 'تقرير طلب'), M, M + 74, 26, 500, '#6b7280');
  doc.sheet.y = M + 120;
  doc.sheet.ctx.fillStyle = '#111827';
  doc.sheet.ctx.fillRect(M, doc.sheet.y, W - M * 2, 3);
  doc.sheet.y += 60;
  drawLine(doc.sheet.ctx, r.code, M, doc.sheet.y, 46, 800, '#111827');
  doc.sheet.y += 54;
  drawLine(doc.sheet.ctx, statusLabel(r.status), M, doc.sheet.y, 28, 600, '#2563eb');
  doc.sheet.y += 40;

  field(doc, t('Service', 'الخدمة'), catLabel(r.category));
  field(doc, t('When', 'الوقت'), urgLabel(r.urgency));
  field(doc, t('Created', 'تاريخ الطلب'), S.fmtDate(r.createdAt, lang));
  field(doc, t('Price', 'السعر'), r.price !== undefined ? r.price + ' EGP' : '-');
  const customer = S.userById(r.customerId);
  field(doc, t('Customer', 'العميل'), customer ? customer.name + ' · ' + customer.phone : '-');
  const tech = S.userById(r.technicianId);
  field(doc, t('Technician', 'الفني'), tech ? tech.name + ' · ' + tech.phone : t('Not assigned', 'غير معين'));
  field(doc, t('Address', 'العنوان'), r.address);
  field(doc, t('Problem', 'المشكلة'), r.description);
  field(
    doc,
    t('Payment', 'الدفع'),
    (r.pay === 'online' ? t('Online', 'أونلاين') : t('Cash', 'كاش')) + ' · ' + (r.paid ? t('Paid', 'مدفوع') : t('Not paid yet', 'لم يُدفع'))
  );

  const groups: { ids: string[]; title: string; caption: string }[] = [
    { ids: r.photos || [], title: t('Photos from the customer', 'صور العميل'), caption: t('Customer photo', 'صورة من العميل') },
    { ids: r.beforePhotos || [], title: t('Before photos from the technician', 'صور قبل الشغل من الفني'), caption: t('Before', 'قبل') },
    { ids: r.afterPhotos || [], title: t('After photos from the technician', 'صور بعد الشغل من الفني'), caption: t('After', 'بعد') },
  ];

  for (const group of groups) {
    if (!group.ids.length) continue;
    const list = await P.getPhotos(group.ids);
    const images: HTMLImageElement[] = [];
    for (const photo of list) {
      const img = await loadImage(photo.dataUrl);
      if (img) images.push(img);
    }
    if (!images.length) continue;
    heading(doc, group.title, 450);
    photoGrid(doc, images, group.caption);
  }

  if (!doc.pages.length && !groups.some((g) => g.ids.length)) {
    heading(doc, t('No photos on this request', 'مفيش صور على الطلب ده'));
  }

  footer(doc);
  doc.pages.push(doc.sheet.canvas.toDataURL('image/jpeg', 0.92));

  const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
  doc.pages.forEach((image, i) => {
    if (i > 0) pdf.addPage();
    pdf.addImage(image, 'JPEG', 0, 0, 210, 297);
  });
  pdf.save('Mehnty-' + r.code + '.pdf');
}
