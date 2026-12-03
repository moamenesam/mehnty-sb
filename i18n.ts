/* Mehnty app - language state and copy */

import type { Role, Status } from './store';

export type Lang = 'en' | 'ar';

const KEY = 'mehnty.lang';
let lang: Lang = (typeof localStorage !== 'undefined' && (localStorage.getItem(KEY) as Lang)) || 'en';
const subs = new Set<() => void>();

function apply() {
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
}

export function initLang() {
  apply();
}

export function getLang(): Lang {
  return lang;
}

export function setLang(l: Lang) {
  lang = l;
  try {
    localStorage.setItem(KEY, l);
  } catch (e) {
    /* ignore */
  }
  apply();
  subs.forEach((f) => f());
}

export function subscribeLang(fn: () => void): () => void {
  subs.add(fn);
  return () => {
    subs.delete(fn);
  };
}

export function t(en: string, ar: string): string {
  return lang === 'ar' ? ar : en;
}

/* ---------- dictionaries ---------- */

export const CATEGORIES: { key: string; en: string; ar: string }[] = [
  { key: 'plumbing', en: 'Plumbing', ar: 'سباكة' },
  { key: 'electrical', en: 'Electrical', ar: 'كهرباء' },
  { key: 'ac', en: 'AC', ar: 'تكييف' },
  { key: 'painting', en: 'Painting', ar: 'نقاشة' },
  { key: 'carpentry', en: 'Carpentry', ar: 'نجارة' },
  { key: 'aluminium', en: 'Aluminium', ar: 'ألوميتال' },
  { key: 'appliances', en: 'Appliances', ar: 'أجهزة' },
  { key: 'doors', en: 'Doors and locks', ar: 'أبواب وأقفال' },
  { key: 'other', en: 'Something else', ar: 'حاجة تانية' },
];

export const URGENCIES: { key: string; en: string; ar: string }[] = [
  { key: 'today', en: 'Today', ar: 'النهاردة' },
  { key: 'week', en: 'This week', ar: 'الأسبوع ده' },
  { key: 'flexible', en: 'Flexible', ar: 'مرن' },
];

export function catLabel(key: string): string {
  const c = CATEGORIES.find((x) => x.key === key);
  if (!c) return key;
  return lang === 'ar' ? c.ar : c.en;
}

export function urgLabel(key: string): string {
  const u = URGENCIES.find((x) => x.key === key);
  if (!u) return key;
  return lang === 'ar' ? u.ar : u.en;
}

export const STATUS_LABEL: Record<Status, { en: string; ar: string }> = {
  open: { en: 'Open', ar: 'مفتوح' },
  quoted: { en: 'Price quoted', ar: 'سعر مقترح' },
  approved: { en: 'Price approved', ar: 'السعر متوافق عليه' },
  in_progress: { en: 'In progress', ar: 'جاري التنفيذ' },
  done: { en: 'Done', ar: 'تم' },
  rated: { en: 'Rated', ar: 'تم التقييم' },
  cancelled: { en: 'Cancelled', ar: 'ملغي' },
};

export function statusLabel(s: Status): string {
  const x = STATUS_LABEL[s];
  return lang === 'ar' ? x.ar : x.en;
}

export const ROLE_LABEL: Record<Role, { en: string; ar: string }> = {
  customer: { en: 'Customer', ar: 'عميل' },
  technician: { en: 'Technician', ar: 'فني' },
  admin: { en: 'Admin', ar: 'الإدارة' },
};

export function roleLabel(r: Role): string {
  const x = ROLE_LABEL[r];
  return lang === 'ar' ? x.ar : x.en;
}
