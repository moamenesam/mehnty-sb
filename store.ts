/* Mehnty app - Supabase backed store. Reads come from an in-memory cache that is
   refreshed from the database; every action writes to Supabase and then refreshes. */

import { sb } from './lib/sb';
import * as P from './photos';

export type Role = 'customer' | 'technician' | 'admin';
export type Status = 'open' | 'quoted' | 'approved' | 'in_progress' | 'done' | 'rated' | 'cancelled';

export interface Rating {
  stars: number;
  comment?: string;
  at: string;
  by: string;
}

export interface Msg {
  id: string;
  by: string;
  name: string;
  text: string;
  at: string;
}

export interface ReqEvent {
  status: Status;
  at: string;
  by: string;
  kind?: 'status' | 'note';
  text?: string;
  note?: string;
}

export interface User {
  id: string;
  role: Role;
  name: string;
  phone: string;
  area: string;
  active: boolean;
  verified: boolean;
  createdAt: string;
  cats?: string[];
  favs?: string[];
  docs?: { idCard?: string; criminal?: string };
  geo?: { lat: number; lng: number };
}

export interface Req {
  id: string;
  code: string;
  customerId: string;
  category: string;
  description: string;
  address: string;
  urgency: string;
  status: Status;
  technicianId: string | null;
  createdAt: string;
  updatedAt: string;
  events: ReqEvent[];
  photos?: string[];
  beforePhotos?: string[];
  afterPhotos?: string[];
  price?: number;
  priceNote?: string;
  customerRating?: Rating;
  techRating?: Rating;
  msgs?: Msg[];
  pay?: 'cash' | 'online';
  paid?: boolean;
  geo?: { lat: number; lng: number; acc?: number };
}

export interface Notif {
  id: string;
  kind: string;
  requestId: string;
  actorId?: string;
  read: boolean;
  at: string;
}

export interface DB {
  users: User[];
  requests: Req[];
  session: string | null;
  notifs: Notif[];
}

const PHONE_RE = /^(\+?20)?0?1[0-9]{9}$/;

let db: DB = { users: [], requests: [], session: null, notifs: [] };
let ready = false;
let loading: Promise<void> | null = null;
const subs = new Set<() => void>();

export function subscribe(fn: () => void): () => void {
  subs.add(fn);
  return () => {
    subs.delete(fn);
  };
}

function notify() {
  subs.forEach((f) => f());
}

export function getDB(): DB {
  return db;
}

export function isReady(): boolean {
  return ready;
}

export function uid(prefix = 'u'): string {
  return prefix + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

export function normalizePhone(raw: string): string {
  return raw.replace(/[\s\-()]/g, '');
}

export function emailFor(phoneRaw: string): string {
  return normalizePhone(phoneRaw) + '@mehnty.app';
}

/* ---------- loading ---------- */

type Row = Record<string, any>;

function mapUser(
  p: Row,
  cats: Row[],
  favs: Row[],
  meId: string | null,
  docMap: Record<string, { idCard?: string; criminal?: string }>
): User {
  return {
    id: p.id,
    role: p.role as Role,
    name: p.name || '',
    phone: p.phone || '',
    area: p.area || '',
    active: p.active !== false,
    verified: p.verified === true,
    createdAt: p.created_at,
    cats: cats.filter((c) => c.technician_id === p.id).map((c) => c.category),
    favs: meId && p.id === meId ? favs.map((f) => f.technician_id) : [],
    docs: docMap[p.id],
    geo: p.lat != null && p.lng != null ? { lat: Number(p.lat), lng: Number(p.lng) } : undefined,
  };
}

export async function refresh(): Promise<void> {
  const { data: sess } = await sb.auth.getSession();
  const meId = sess.session?.user.id || null;
  if (!meId) {
    stopRealtime();
    db = { users: [], requests: [], session: null, notifs: [] };
    ready = true;
    notify();
    return;
  }
  const [profiles, reqs, quotes, ratings, msgs, events, photos, tcats, favs, notifs] = await Promise.all([
    sb.from('profiles').select('*'),
    sb.from('service_requests').select('*').order('created_at', { ascending: false }),
    sb.from('price_quotes').select('*').order('created_at', { ascending: true }),
    sb.from('ratings').select('*'),
    sb.from('messages').select('*').order('created_at', { ascending: true }),
    sb.from('request_events').select('*').order('created_at', { ascending: true }),
    sb.from('request_photos').select('*'),
    sb.from('technician_categories').select('*'),
    sb.from('favourites').select('*'),
    sb.from('notifications').select('*').order('created_at', { ascending: false }),
  ]);

  const pRows: Row[] = (profiles.data as Row[]) || [];
  const byId: Record<string, Row> = {};
  pRows.forEach((p) => (byId[p.id] = p));
  const nameOf = (id: string | null) => (id && byId[id] ? byId[id].name : '');

  const photoRows = (photos.data as Row[]) || [];
  const docMap: Record<string, { idCard?: string; criminal?: string }> = {};
  photoRows
    .filter((x) => (x.kind === 'id_card' || x.kind === 'criminal') && !x.request_id)
    .forEach((x) => {
      const cur = docMap[x.uploaded_by] || {};
      if (x.kind === 'id_card') cur.idCard = x.id;
      else cur.criminal = x.id;
      docMap[x.uploaded_by] = cur;
    });
  const users = pRows.map((p) =>
    mapUser(p, (tcats.data as Row[]) || [], (favs.data as Row[]) || [], meId, docMap)
  );

  const requests: Req[] = ((reqs.data as Row[]) || []).map((r) => {
    const q = ((quotes.data as Row[]) || []).filter((x) => x.request_id === r.id).pop();
    const rr = ((ratings.data as Row[]) || []).filter((x) => x.request_id === r.id);
    const mine = rr.find((x) => x.rater_id === r.customer_id);
    const theirs = rr.find((x) => x.rater_id === r.technician_id);
    const ph = photoRows.filter((x) => x.request_id === r.id);
    return {
      id: r.id,
      code: r.code,
      customerId: r.customer_id,
      category: r.category,
      description: r.description,
      address: r.address,
      urgency: r.urgency,
      status: r.status as Status,
      technicianId: r.technician_id || null,
      createdAt: r.created_at,
      updatedAt: r.updated_at || r.created_at,
      price: q ? Number(q.price) : undefined,
      priceNote: q ? q.note || undefined : undefined,
      paid: r.paid === true,
      pay: (r.pay_method as 'cash' | 'online') || 'cash',
      geo: r.lat != null && r.lng != null ? { lat: Number(r.lat), lng: Number(r.lng) } : undefined,
      photos: ph.filter((x) => x.kind === 'request').map((x) => x.id),
      beforePhotos: ph.filter((x) => x.kind === 'before').map((x) => x.id),
      afterPhotos: ph.filter((x) => x.kind === 'after').map((x) => x.id),
      customerRating: mine
        ? { stars: mine.stars, comment: mine.comment || undefined, at: mine.created_at, by: nameOf(mine.rater_id) }
        : undefined,
      techRating: theirs
        ? { stars: theirs.stars, comment: theirs.comment || undefined, at: theirs.created_at, by: nameOf(theirs.rater_id) }
        : undefined,
      msgs: ((msgs.data as Row[]) || [])
        .filter((m) => m.request_id === r.id)
        .map((m) => ({ id: m.id, by: m.sender_id, name: nameOf(m.sender_id), text: m.body, at: m.created_at })),
      events: ((events.data as Row[]) || [])
        .filter((e) => e.request_id === r.id)
        .map((e) => ({
          status: e.status as Status,
          at: e.created_at,
          by: nameOf(e.actor_id),
          kind: (e.kind as 'status' | 'note') || 'status',
          text: e.text || undefined,
        })),
    };
  });

  const notifRows: Notif[] = ((notifs.data as Row[]) || [])
    .filter((n) => n.user_id === meId)
    .map((n) => ({
      id: n.id,
      kind: n.kind,
      requestId: n.request_id || '',
      actorId: n.actor_id || undefined,
      read: n.read === true,
      at: n.created_at,
    }));

  P.setPhotoPaths(
    photoRows.reduce((acc: Record<string, string>, p) => {
      acc[p.id] = p.url;
      return acc;
    }, {})
  );

  db = { users, requests, session: meId, notifs: notifRows };
  ready = true;
  notify();
  void startRealtime();
}

/* ---------- realtime: keep every open screen current without polling ---------- */

let chan: ReturnType<typeof sb.channel> | null = null;
let chan2: ReturnType<typeof sb.channel> | null = null;
let refreshTimer: ReturnType<typeof setTimeout> | null = null;
let pollTimer: ReturnType<typeof setInterval> | null = null;

function scheduleRefresh() {
  if (refreshTimer) clearTimeout(refreshTimer);
  refreshTimer = setTimeout(() => {
    refreshTimer = null;
    refresh().catch(() => {});
  }, 350);
}

let authWired = false;

function setRealtimeAuth(token: string) {
  const rt = sb.realtime as unknown as { setAuth?: (t: string) => void };
  if (rt && typeof rt.setAuth === 'function') rt.setAuth(token);
}

/* The realtime socket needs the signed-in user's token; an anon-only socket is
   silently filtered by RLS and delivers nothing. Re-subscribe on every session change. */
function wireAuth() {
  if (authWired) return;
  authWired = true;
  sb.auth.onAuthStateChange((event, session) => {
    const token = session?.access_token;
    if (!token) {
      stopRealtime();
      return;
    }
    setRealtimeAuth(token);
    if (event === 'TOKEN_REFRESHED') return;
    if (chan) {
      sb.removeChannel(chan);
      chan = null;
    }
    if (chan2) {
      sb.removeChannel(chan2);
      chan2 = null;
    }
    void startRealtime();
  });
}

export async function startRealtime(): Promise<void> {
  if (chan || !db.session) return;
  wireAuth();
  const { data } = await sb.auth.getSession();
  const token = data.session?.access_token;
  if (!token) return;
  setRealtimeAuth(token);
  if (chan) return;
  /* Only tables that are in the realtime publication belong on the main channel: a
     binding to an unpublished table makes the server accept the join and then deliver
     nothing at all, which is exactly how chat went silent. */
  chan = sb
    .channel('mehnty-live')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, scheduleRefresh)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'service_requests' }, scheduleRefresh)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'request_events' }, scheduleRefresh)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications' }, scheduleRefresh)
    .subscribe((status: string) => {
      if (status !== 'SUBSCRIBED') console.warn('mehnty realtime:', status);
    });
  /* Photos and quotes are not published yet; they get their own channel so they can
     never take the main one down. */
  chan2 = sb
    .channel('mehnty-live-extra')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'price_quotes' }, scheduleRefresh)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'request_photos' }, scheduleRefresh)
    .subscribe();
  /* Safety net: if the live socket drops, screens still catch up on their own. */
  if (pollTimer) clearInterval(pollTimer);
  pollTimer = setInterval(() => {
    if (typeof document !== 'undefined' && document.visibilityState === 'visible') scheduleRefresh();
  }, 6000);
}

export function stopRealtime(): void {
  if (chan) {
    sb.removeChannel(chan);
    chan = null;
  }
  if (chan2) {
    sb.removeChannel(chan2);
    chan2 = null;
  }
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
}

export function boot(): Promise<void> {
  if (!loading) loading = refresh().catch(() => {
    ready = true;
    notify();
  });
  return loading;
}

/* ---------- reads ---------- */

export function currentUser(): User | null {
  if (!db.session) return null;
  return db.users.find((x) => x.id === db.session) || null;
}

export function userById(id: string | null): User | null {
  if (!id) return null;
  return db.users.find((u) => u.id === id) || null;
}

export function requestById(id: string): Req | null {
  return db.requests.find((r) => r.id === id) || null;
}

export function nextCode(): string {
  return '';
}

export function techCats(userId: string): string[] {
  const u = userById(userId);
  return (u && u.cats) || [];
}

export function requestMatchesTech(r: Req, userId: string): boolean {
  const cats = techCats(userId);
  if (!cats.length) return true;
  return cats.indexOf(r.category) >= 0;
}

export function isVerified(userId: string | null): boolean {
  const u = userById(userId);
  return !!u && (u.role !== 'technician' || !!u.verified);
}

export function ratingOf(userId: string): { avg: number; count: number } {
  const stars: number[] = [];
  for (const r of db.requests) {
    if (r.technicianId === userId && r.customerRating) stars.push(r.customerRating.stars);
    if (r.customerId === userId && r.techRating) stars.push(r.techRating.stars);
  }
  if (!stars.length) return { avg: 0, count: 0 };
  const sum = stars.reduce((a, b) => a + b, 0);
  return { avg: Math.round((sum / stars.length) * 10) / 10, count: stars.length };
}

export function completedJobs(userId: string): number {
  return db.requests.filter((r) => r.technicianId === userId && (r.status === 'done' || r.status === 'rated')).length;
}

export function workPhotos(userId: string): string[] {
  const ids: string[] = [];
  for (const r of db.requests) {
    if (r.technicianId !== userId) continue;
    if (r.status !== 'done' && r.status !== 'rated') continue;
    ids.push(...(r.beforePhotos || []), ...(r.afterPhotos || []));
  }
  return ids.slice(0, 12);
}

export function technicians(): User[] {
  return db.users.filter((u) => u.role === 'technician' && u.active);
}

export function notifications(_userId?: string): Notif[] {
  return db.notifs;
}

export function isFav(techId: string): boolean {
  const me = currentUser();
  return !!me && (me.favs || []).indexOf(techId) >= 0;
}

export function distanceKm(
  a?: { lat: number; lng: number },
  b?: { lat: number; lng: number }
): number | null {
  if (!a || !b) return null;
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const la1 = (a.lat * Math.PI) / 180;
  const la2 = (b.lat * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(la1) * Math.cos(la2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return Math.round(2 * R * Math.asin(Math.sqrt(h)) * 10) / 10;
}

/* ---------- auth ---------- */

export async function signUp(input: {
  role: Role;
  name: string;
  phone: string;
  password: string;
  area?: string;
}): Promise<{ ok: boolean; error?: string }> {
  const name = input.name.trim();
  const phone = normalizePhone(input.phone);
  if (name.length < 2) return { ok: false, error: 'name' };
  if (!PHONE_RE.test(phone)) return { ok: false, error: 'phone' };
  if (input.password.length < 6) return { ok: false, error: 'password' };
  const { error } = await sb.auth.signUp({
    email: emailFor(phone),
    password: input.password,
    options: {
      data: { role: input.role, name, phone, area: (input.area || '').trim() },
    },
  });
  if (error) {
    const msg = (error.message || '').toLowerCase();
    if (msg.indexOf('already') >= 0 || msg.indexOf('registered') >= 0) return { ok: false, error: 'exists' };
    return { ok: false, error: 'error' };
  }
  await refresh();
  return { ok: true };
}

export async function signIn(phoneRaw: string, password: string): Promise<{ ok: boolean; error?: string }> {
  const { error } = await sb.auth.signInWithPassword({ email: emailFor(phoneRaw), password });
  if (error) {
    const msg = (error.message || '').toLowerCase();
    if (msg.indexOf('invalid') >= 0) return { ok: false, error: 'wrongpass' };
    return { ok: false, error: 'nouser' };
  }
  await refresh();
  const me = currentUser();
  if (!me) return { ok: false, error: 'nouser' };
  if (!me.active) {
    await sb.auth.signOut();
    db = { users: [], requests: [], session: null, notifs: [] };
    notify();
    return { ok: false, error: 'suspended' };
  }
  return { ok: true };
}

export async function deleteAccount(): Promise<{ ok: boolean; error?: string }> {
  const me = currentUser();
  if (!me) return { ok: false, error: 'nouser' };
  /* The backend's security definer RPC removes the auth user, its rows and its storage
     files. The session is dead afterwards, so the client signs out locally. */
  const rpc = await sb.rpc('delete_my_account');
  if (rpc.error) return { ok: false, error: rpc.error.message || 'delete' };
  await signOut();
  return { ok: true };
}

export async function signOut(): Promise<void> {
  stopRealtime();
  await sb.auth.signOut();
  db = { users: [], requests: [], session: null, notifs: [] };
  notify();
}

/* ---------- writes ---------- */

async function after(): Promise<void> {
  await refresh();
}

export async function createRequest(input: {
  category: string;
  description: string;
  address: string;
  urgency: string;
  photos?: string[];
  pay?: 'cash' | 'online';
  geo?: { lat: number; lng: number; acc?: number };
}): Promise<{ ok: boolean; error?: string; id?: string }> {
  const me = currentUser();
  if (!me || me.role !== 'customer') return { ok: false, error: 'auth' };
  if (!input.category) return { ok: false, error: 'category' };
  if (input.description.trim().length < 5) return { ok: false, error: 'description' };
  if (input.address.trim().length < 3) return { ok: false, error: 'address' };
  const { data, error } = await sb
    .from('service_requests')
    .insert({
      customer_id: me.id,
      category: input.category,
      description: input.description.trim(),
      address: input.address.trim(),
      urgency: input.urgency,
      pay_method: input.pay || 'cash',
      lat: input.geo ? input.geo.lat : null,
      lng: input.geo ? input.geo.lng : null,
      status: 'open',
    })
    .select('id')
    .single();
  if (error || !data) return { ok: false, error: 'error' };
  const id = (data as Row).id as string;
  if (input.photos && input.photos.length) {
    await sb.from('request_photos').insert(
      input.photos.map((path) => ({ request_id: id, url: path, kind: 'request', uploaded_by: me.id }))
    );
  }
  await after();
  return { ok: true, id };
}

/* The customer can change what they asked for while the request is still open,
   i.e. before any technician has quoted on it. */
export async function editRequest(
  id: string,
  input: { category: string; description: string; address: string; urgency: string }
): Promise<{ ok: boolean; error?: string }> {
  const me = currentUser();
  const r = requestById(id);
  if (!me || !r) return { ok: false, error: 'auth' };
  if (me.role !== 'customer' || r.customerId !== me.id) return { ok: false, error: 'auth' };
  if (r.status !== 'open') return { ok: false, error: 'state' };
  if (!input.category) return { ok: false, error: 'category' };
  if (input.description.trim().length < 5) return { ok: false, error: 'description' };
  if (input.address.trim().length < 3) return { ok: false, error: 'address' };
  const { error } = await sb
    .from('service_requests')
    .update({
      category: input.category,
      description: input.description.trim(),
      address: input.address.trim(),
      urgency: input.urgency,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id);
  if (error) return { ok: false, error: 'error' };
  await sb.from('request_events').insert({
    request_id: id,
    status: 'open',
    actor_id: me.id,
    kind: 'note',
    text: 'edited',
  });
  await after();
  return { ok: true };
}

export async function quoteRequest(id: string, price: number, note?: string): Promise<{ ok: boolean; error?: string }> {
  const me = currentUser();
  if (!me || me.role !== 'technician') return { ok: false, error: 'auth' };
  if (!me.verified) return { ok: false, error: 'unverified' };
  const amount = Math.round(Number(price));
  if (!isFinite(amount) || amount <= 0 || amount > 100000) return { ok: false, error: 'price' };
  const { error: e1 } = await sb
    .from('price_quotes')
    .insert({ request_id: id, technician_id: me.id, price: amount, note: (note || '').trim().slice(0, 200) || null });
  if (e1) return { ok: false, error: 'error' };
  const { error: e2 } = await sb
    .from('service_requests')
    .update({ technician_id: me.id, status: 'quoted', updated_at: new Date().toISOString() })
    .eq('id', id);
  if (e2) return { ok: false, error: 'state' };
  await after();
  return { ok: true };
}

async function setStatus(id: string, status: Status, extra?: Row): Promise<{ ok: boolean; error?: string }> {
  const patch: Row = { status, updated_at: new Date().toISOString(), ...(extra || {}) };
  const { error } = await sb.from('service_requests').update(patch).eq('id', id);
  if (error) {
    const msg = (error.message || '').toLowerCase();
    if (msg.indexOf('not allowed') >= 0) return { ok: false, error: 'state' };
    return { ok: false, error: 'error' };
  }
  await after();
  return { ok: true };
}

export async function approveQuote(id: string): Promise<{ ok: boolean; error?: string }> {
  const r = requestById(id);
  const me = currentUser();
  if (!r || !me || r.customerId !== me.id) return { ok: false, error: 'auth' };
  if (r.status !== 'quoted') return { ok: false, error: 'state' };
  return setStatus(id, 'approved');
}

export async function declineQuote(id: string): Promise<{ ok: boolean; error?: string }> {
  const r = requestById(id);
  const me = currentUser();
  if (!r || !me || r.customerId !== me.id) return { ok: false, error: 'auth' };
  if (r.status !== 'quoted') return { ok: false, error: 'state' };
  return setStatus(id, 'open', { technician_id: null });
}

export async function updateStatus(id: string, status: Status): Promise<{ ok: boolean; error?: string }> {
  const me = currentUser();
  if (!me) return { ok: false, error: 'auth' };
  return setStatus(id, status);
}

export async function cancelRequest(id: string, reason?: string): Promise<{ ok: boolean; error?: string }> {
  const me = currentUser();
  const r = requestById(id);
  if (!me || !r) return { ok: false, error: 'auth' };
  const isOwner = r.customerId === me.id;
  /* A technician can drop a job they already priced and the customer accepted,
     up to the point the work is marked done. */
  const isAssignedTech =
    me.role === 'technician' &&
    r.technicianId === me.id &&
    (r.status === 'approved' || r.status === 'in_progress');
  if (me.role !== 'admin' && !isOwner && !isAssignedTech) return { ok: false, error: 'auth' };
  const res = await setStatus(id, 'cancelled');
  if (!res.ok) return res;
  const why = (reason || '').trim().slice(0, 300);
  if (why) {
    await sb.from('request_events').insert({
      request_id: id,
      status: 'cancelled',
      actor_id: me.id,
      kind: 'note',
      text: (isAssignedTech ? 'tech_cancelled: ' : 'cancelled: ') + why,
    });
    await after();
  }
  return { ok: true };
}

export async function addRequestPhotos(id: string, paths: string[]): Promise<{ ok: boolean; error?: string }> {
  const me = currentUser();
  if (!me || !paths.length) return { ok: false, error: 'auth' };
  const { error } = await sb
    .from('request_photos')
    .insert(paths.map((p) => ({ request_id: id, url: p, kind: 'request', uploaded_by: me.id })));
  if (error) return { ok: false, error: 'error' };
  await after();
  return { ok: true };
}

export async function addJobPhoto(
  id: string,
  kind: 'before' | 'after',
  paths: string[]
): Promise<{ ok: boolean; error?: string }> {
  const me = currentUser();
  if (!me) return { ok: false, error: 'auth' };
  if (!paths.length) return { ok: false, error: 'empty' };
  const { error } = await sb
    .from('request_photos')
    .insert(paths.map((p) => ({ request_id: id, url: p, kind, uploaded_by: me.id })));
  if (error) return { ok: false, error: 'error' };
  await after();
  return { ok: true };
}

export async function noteJob(id: string, text: string): Promise<{ ok: boolean; error?: string }> {
  const me = currentUser();
  const r = requestById(id);
  if (!me || !r) return { ok: false, error: 'auth' };
  await sb.from('request_events').insert({
    request_id: id,
    status: r.status,
    actor_id: me.id,
    kind: 'note',
    text,
  });
  await after();
  return { ok: true };
}

export async function sendMessage(id: string, text: string): Promise<{ ok: boolean; error?: string }> {
  const me = currentUser();
  if (!me) return { ok: false, error: 'auth' };
  const body = text.trim().slice(0, 1000);
  if (!body) return { ok: false, error: 'empty' };
  const { error } = await sb.from('messages').insert({ request_id: id, sender_id: me.id, body });
  if (error) return { ok: false, error: 'error' };
  await after();
  return { ok: true };
}

async function rate(id: string, stars: number, comment: string | undefined, which: 'tech' | 'customer') {
  const me = currentUser();
  const r = requestById(id);
  if (!me || !r) return { ok: false, error: 'auth' };
  const s = Math.round(Number(stars));
  if (!(s >= 1 && s <= 5)) return { ok: false, error: 'stars' };
  const ratee = which === 'tech' ? r.technicianId : r.customerId;
  if (!ratee) return { ok: false, error: 'state' };
  const { error } = await sb.from('ratings').insert({
    request_id: id,
    rater_id: me.id,
    ratee_id: ratee,
    stars: s,
    comment: (comment || '').trim().slice(0, 300) || null,
  });
  if (error) return { ok: false, error: 'already' };
  await after();
  return { ok: true };
}

export function rateTechnician(id: string, stars: number, comment?: string) {
  return rate(id, stars, comment, 'tech');
}

export function rateCustomer(id: string, stars: number, comment?: string) {
  return rate(id, stars, comment, 'customer');
}

export async function setPayMethod(id: string, pay: 'cash' | 'online'): Promise<{ ok: boolean; error?: string }> {
  const { error } = await sb.from('service_requests').update({ pay_method: pay }).eq('id', id);
  if (error) return { ok: false, error: 'error' };
  await after();
  return { ok: true };
}

export async function markPaid(id: string, paid: boolean): Promise<{ ok: boolean; error?: string }> {
  const me = currentUser();
  if (!me) return { ok: false, error: 'auth' };
  const { error } = await sb.from('service_requests').update({ paid }).eq('id', id);
  if (error) return { ok: false, error: 'error' };
  await sb.from('request_events').insert({
    request_id: id,
    status: 'done',
    actor_id: me.id,
    kind: 'note',
    text: paid ? 'payment_collected' : 'payment_unset',
  });
  await after();
  return { ok: true };
}

export async function setUserDocs(
  id: string,
  idPath: string,
  criminalPath: string
): Promise<{ ok: boolean; error?: string }> {
  const { error } = await sb.from('request_photos').insert([
    { request_id: null, url: idPath, kind: 'id_card', uploaded_by: id },
    { request_id: null, url: criminalPath, kind: 'criminal', uploaded_by: id },
  ]);
  if (error) return { ok: false, error: 'error' };
  await after();
  return { ok: true };
}

export function hasDocs(id: string): boolean {
  const u = userById(id);
  return !!u && !!u.docs && !!u.docs.idCard && !!u.docs.criminal;
}

export async function setVerified(id: string, verified: boolean): Promise<{ ok: boolean; error?: string }> {
  const { error } = await sb.from('profiles').update({ verified }).eq('id', id);
  if (error) return { ok: false, error: 'auth' };
  await after();
  return { ok: true };
}

export async function setUserActive(id: string, active: boolean): Promise<{ ok: boolean; error?: string }> {
  const { error } = await sb.from('profiles').update({ active }).eq('id', id);
  if (error) return { ok: false, error: 'auth' };
  await after();
  return { ok: true };
}

/* ---------- admin: create and remove accounts ---------- */

/* The backend creates the auth user and its admin profile in one security definer
   RPC, so the client never holds a service key. */
export async function adminAddAdmin(input: {
  name: string;
  phone: string;
  password: string;
}): Promise<{ ok: boolean; error?: string; phone?: string }> {
  const me = currentUser();
  if (!me || me.role !== 'admin') return { ok: false, error: 'auth' };
  /* The number is sent as typed; the RPC strips spaces, dashes and brackets itself.
     Every other check is the backend's, and its message is shown as it comes. */
  const phone = input.phone.replace(/[\s\-()]/g, '');
  if (!PHONE_RE.test(phone)) return { ok: false, error: 'phone' };
  const rpc = await sb.rpc('admin_add_admin', {
    p_name: input.name,
    p_mobile: input.phone,
    p_password: input.password,
  });
  if (rpc.error) return { ok: false, error: rpc.error.message || 'error' };
  await after();
  return { ok: true, phone };
}

/* Removes the auth user, its profile, its requests and its files on the server. */
export async function adminDeleteUser(id: string): Promise<{ ok: boolean; error?: string }> {
  const me = currentUser();
  if (!me || me.role !== 'admin') return { ok: false, error: 'auth' };
  if (id === me.id) return { ok: false, error: 'auth' };
  const target = userById(id);
  if (!target) return { ok: false, error: 'nouser' };
  if (target.role === 'admin') return { ok: false, error: 'auth' };
  const rpc = await sb.rpc('admin_delete_user', { p_target: id });
  if (rpc.error) return { ok: false, error: rpc.error.message || 'error' };
  await after();
  return { ok: true };
}

export async function toggleFav(techId: string): Promise<{ ok: boolean; error?: string }> {
  const me = currentUser();
  if (!me || me.role !== 'customer') return { ok: false, error: 'auth' };
  if (isFav(techId)) {
    await sb.from('favourites').delete().eq('customer_id', me.id).eq('technician_id', techId);
  } else {
    await sb.from('favourites').insert({ customer_id: me.id, technician_id: techId });
  }
  await after();
  return { ok: true };
}

export async function updateProfile(input: {
  name: string;
  phone: string;
  area?: string;
  cats?: string[];
  geo?: { lat: number; lng: number };
}): Promise<{ ok: boolean; error?: string }> {
  const me = currentUser();
  if (!me) return { ok: false, error: 'auth' };
  const name = input.name.trim();
  const phone = normalizePhone(input.phone);
  if (name.length < 2) return { ok: false, error: 'name' };
  if (!PHONE_RE.test(phone)) return { ok: false, error: 'phone' };
  const patch: Row = { name, phone };
  if (input.area !== undefined) patch.area = input.area.trim();
  if (input.geo !== undefined) {
    patch.lat = input.geo.lat;
    patch.lng = input.geo.lng;
  }
  const { error } = await sb.from('profiles').update(patch).eq('id', me.id);
  if (error) {
    const msg = (error.message || '').toLowerCase();
    if (msg.indexOf('duplicate') >= 0 || msg.indexOf('unique') >= 0) return { ok: false, error: 'exists' };
    return { ok: false, error: 'error' };
  }
  if (input.cats !== undefined && me.role === 'technician') {
    await sb.from('technician_categories').delete().eq('technician_id', me.id);
    if (input.cats.length) {
      await sb
        .from('technician_categories')
        .insert(input.cats.map((c) => ({ technician_id: me.id, category: c })));
    }
  }
  await after();
  return { ok: true };
}

export async function changePassword(current: string, next: string): Promise<{ ok: boolean; error?: string }> {
  const me = currentUser();
  if (!me) return { ok: false, error: 'auth' };
  if (next.length < 6) return { ok: false, error: 'password' };
  if (next === current) return { ok: false, error: 'samepass' };
  const check = await sb.auth.signInWithPassword({ email: emailFor(me.phone), password: current });
  if (check.error) return { ok: false, error: 'wrongpass' };
  const { error } = await sb.auth.updateUser({ password: next });
  if (error) return { ok: false, error: 'password' };
  return { ok: true };
}

export async function resetAll(): Promise<void> {
  await signOut();
}

/* ---------- helpers ---------- */

export function fmtDate(iso: string, lang: string): string {
  const d = new Date(iso);
  const loc = lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB';
  try {
    return new Intl.DateTimeFormat(loc, {
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
    }).format(d);
  } catch (e) {
    return d.toISOString().slice(0, 16).replace('T', ' ');
  }
}
