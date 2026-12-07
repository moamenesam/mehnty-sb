import { useState, useEffect, useSyncExternalStore, Fragment, FormEvent, ChangeEvent } from 'react';
import * as S from './store';
import * as P from './photos';
import {
  t,
  getLang,
  subscribeLang,
  catLabel,
  urgLabel,
  statusLabel,
  roleLabel,
  CATEGORIES,
  URGENCIES,
} from './i18n';
import { SUPPORT_PHONE, SUPPORT_EMAIL } from './support';
import { downloadRequestPdf } from './pdf';

function IconPencilSmall() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </svg>
  );
}

function IconXSmall() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M18 6 6 18" />
      <path d="m6 6 12 12" />
    </svg>
  );
}

export function useDB() {
  return useSyncExternalStore(S.subscribe, S.getDB);
}

export function useLang() {
  return useSyncExternalStore(subscribeLang, getLang);
}

/* ---------- shared bits ---------- */

export function StatusPill({ s }: { s: S.Status }) {
  return <span className={'pill ' + s}>{statusLabel(s)}</span>;
}

/* Verified technician mark: Material Symbols "verified" from Google's icon library,
   filled and tinted light blue. */
export function VerifiedBadge() {
  return (
    <span
      className="vbadge"
      role="img"
      title={t('Verified by Mehnty', 'موثّق من مهنتي')}
      aria-label={t('Verified by Mehnty', 'موثّق من مهنتي')}
    >
      <span className="material-symbols-rounded" aria-hidden="true">
        verified
      </span>
    </span>
  );
}

export function Empty({ title, text }: { title: string; text: string }) {
  return (
    <div className="empty">
      <div className="ico">+</div>
      <b>{title}</b>
      <p className="muted">{text}</p>
    </div>
  );
}

/* Complaints entry point shown at the bottom of the home screens. */
function SupportLink({ navigate }: { navigate: (p: string) => void }) {
  return (
    <div className="btnrow" style={{ marginTop: 12 }}>
      <button className="btn ghost sm" onClick={() => navigate('/support')}>
        {t('Complaints and help', 'الشكاوي والمساعدة')}
      </button>
    </div>
  );
}

const NOTE_LABEL: Record<string, { en: string; ar: string }> = {
  before_photo: { en: 'Before photo added', ar: 'صورة قبل الشغل' },
  after_photo: { en: 'After photo added', ar: 'صورة بعد الشغل' },
  before_skipped: { en: 'Started without a before photo', ar: 'بدأ من غير صورة قبل' },
  after_skipped: { en: 'Finished without an after photo', ar: 'خلص من غير صورة بعد' },
  quote_declined: { en: 'Customer declined the price - request is open again', ar: 'العميل رفض السعر - الطلب رجع مفتوح' },
  chat_started: { en: 'Conversation started', ar: 'بدأت المحادثة' },
  cancelled: { en: 'Request cancelled', ar: 'الطلب اتلغى' },
  tech_cancelled: { en: 'Technician cancelled the job', ar: 'الفني ألغى الشغل' },
  edited: { en: 'Request edited by the customer', ar: 'العميل عدّل الطلب' },
  rated_technician: { en: 'Customer rated the technician', ar: 'العميل قيّم الفني' },
  rated_customer: { en: 'Technician rated the customer', ar: 'الفني قيّم العميل' },
  payment_collected: { en: 'Payment collected', ar: 'الدفع اتحصّل' },
  payment_unset: { en: 'Payment marked as not collected', ar: 'الدفع اتشال' },
};

/* average rating, computed from stored ratings */
export function RatingLine({ userId }: { userId: string }) {
  const r = S.ratingOf(userId);
  if (!r.count) return null;
  return (
    <span className="ratingline" title={t('Average rating', 'متوسط التقييم')}>
      <span aria-hidden="true">★</span>
      {r.avg.toFixed(1)}
      <span style={{ fontWeight: 500, opacity: 0.75 }}>({r.count})</span>
    </span>
  );
}

function StarPick({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  return (
    <div className="stars" role="group" aria-label={t('Stars', 'النجوم')}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          className={'starbtn' + (n <= value ? ' on' : '')}
          aria-label={String(n)}
          onClick={() => onChange(n)}
        >
          ★
        </button>
      ))}
    </div>
  );
}

export function Timeline({ events }: { events: S.ReqEvent[] }) {
  const lang = useLang();
  return (
    <ul className="timeline">
      {events.map((e, i) => {
        const raw = e.kind === 'note' && e.text ? e.text : '';
        const cancel = raw.match(/^(tech_)?cancelled:\s*(.+)$/);
        const note = raw && !cancel ? NOTE_LABEL[raw] : null;
        let label = statusLabel(e.status);
        if (cancel) {
          const c = cancel[1] ? NOTE_LABEL.tech_cancelled : NOTE_LABEL.cancelled;
          label = (getLang() === 'ar' ? c.ar : c.en) + ': ' + cancel[2];
        } else if (note) {
          label = getLang() === 'ar' ? note.ar : note.en;
        } else if (raw) {
          label = raw;
        }
        return (
          <li key={i}>
            <b>{e.note ? label + ': ' + e.note : label}</b>
            <span>
              {S.fmtDate(e.at, lang)} · {e.by}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function ReqCard({ r, onOpen }: { r: S.Req; onOpen: () => void }) {
  const lang = useLang();
  return (
    <button className="req" onClick={onOpen}>
      <div className="top">
        <span className="cat">{catLabel(r.category)}</span>
        <StatusPill s={r.status} />
      </div>
      <p className="desc" dir="auto">{r.description}</p>
      <div className="meta">
        <span dir="auto">{r.address}</span>
        <span>{urgLabel(r.urgency)}</span>
      </div>
      <div className="foot">
        <span className="code">{r.code}</span>
        {r.price !== undefined && <span className="price-tag">{r.price} EGP</span>}
        <span className="spacer" />
        <span>{S.fmtDate(r.createdAt, lang)}</span>
      </div>
    </button>
  );
}

/* ---------- customer ---------- */

export function CustomerPage({
  user,
  sub,
  navigate,
}: {
  user: S.User;
  sub: string[];
  navigate: (p: string) => void;
}) {
  useDB();
  const lang = useLang();

  if (sub[0] === 'techs') return <TechSearch user={user} navigate={navigate} />;
  if (sub[0] === 'new') return <NewRequest user={user} navigate={navigate} />;
  if (sub[0] === 'r' && sub[1]) {
    const r = S.requestById(sub[1]);
    if (r && r.customerId === user.id) return <RequestView r={r} user={user} navigate={navigate} />;
    return (
      <div className="wrap">
        <p className="muted">{t('Request not found.', 'الطلب مش موجود.')}</p>
        <button className="btn alt sm" onClick={() => navigate('/customer')}>
          {t('Back', 'رجوع')}
        </button>
      </div>
    );
  }

  const mine = S.getDB().requests.filter((r) => r.customerId === user.id);
  const favTechs = S.technicians().filter((tc) => S.isFav(tc.id));
  const closed = (s: S.Status) => s === 'done' || s === 'rated' || s === 'cancelled';
  const active = mine.filter((r) => !closed(r.status));
  const past = mine.filter((r) => closed(r.status));

  return (
    <div className="wrap">
      <div className="pagehead">
        <div className="grow">
          <h1 className="h1">{t('My requests', 'طلباتي')}</h1>
          <p className="muted">
            {t('Track every job you booked, from request to done.', 'تابع كل طلب من أول ما تطلبه لحد ما يخلص.')}
          </p>
        </div>
        <button className="btn ghost" onClick={() => navigate('/customer/techs')}>
          {t('Find a technician', 'دوّر على فني')}
        </button>
        <button className="btn coral" onClick={() => navigate('/customer/new')}>
          {t('Request a technician', 'اطلب فني')}
        </button>
      </div>

      {favTechs.length > 0 && (
        <div className="section">
          <h2 className="h2">{t('Favourites', 'المفضلة')}</h2>
          <div className="list">
            {favTechs.map((tc) => (
              <button key={tc.id} className="req" onClick={() => navigate('/tech/' + tc.id)}>
                <div className="top">
                  <span className="cat">{tc.name}</span>
                  {tc.verified && <VerifiedBadge />}
                  <RatingLine userId={tc.id} />
                </div>
                <div className="meta">
                  <span dir="auto">{tc.area || t('Area not set', 'المنطقة مش محددة')}</span>
                  <span>
                    {S.completedJobs(tc.id)}{' '}
                    {S.completedJobs(tc.id) === 1 ? t('job done', 'شغلانة خلصت') : t('jobs done', 'شغلانة خلصت')}
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="section">
        <h2 className="h2">{t('Active', 'الشغال')}</h2>
        {active.length === 0 ? (
          <Empty
            title={t('No active requests', 'مفيش طلبات شغالة')}
            text={t('Book a technician and your request shows up here.', 'اطلب فني وطلبك هيظهر هنا.')}
          />
        ) : (
          <div className="list">
            {active.map((r) => (
              <ReqCard key={r.id} r={r} onOpen={() => navigate('/customer/r/' + r.id)} />
            ))}
          </div>
        )}
      </div>

      {past.length > 0 && (
        <div className="section">
          <h2 className="h2">{t('Finished', 'خلصوا')}</h2>
          <div className="list">
            {past.map((r) => (
              <ReqCard key={r.id} r={r} onOpen={() => navigate('/customer/r/' + r.id)} />
            ))}
          </div>
        </div>
      )}
      <p className="muted" style={{ marginTop: 22 }}>
        {t('Signed in as ', 'مسجل كـ ')}
        {user.name} · {S.fmtDate(user.createdAt, lang)}
      </p>
      <SupportLink navigate={navigate} />
    </div>
  );
}

const MAX_PHOTOS = 4;

type Geo = { lat: number; lng: number; acc?: number };

function osmEmbed(g: { lat: number; lng: number }) {
  const d = 0.004;
  const bbox = [g.lng - d, g.lat - d, g.lng + d, g.lat + d].join(',');
  return (
    'https://www.openstreetmap.org/export/embed.html?bbox=' +
    encodeURIComponent(bbox) +
    '&layer=mapnik&marker=' +
    g.lat +
    ',' +
    g.lng
  );
}

function gmaps(g: { lat: number; lng: number }) {
  return 'https://www.google.com/maps/search/?api=1&query=' + g.lat + ',' + g.lng;
}

function coordsText(g: { lat: number; lng: number; acc?: number }) {
  return g.lat.toFixed(5) + ', ' + g.lng.toFixed(5) + (g.acc ? ' \u00b1' + Math.round(g.acc) + ' m' : '');
}

function NewRequest({ user, navigate }: { user: S.User; navigate: (p: string) => void }) {
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');
  const [address, setAddress] = useState(user.area || '');
  const [urgency, setUrgency] = useState('today');
  const [pay, setPay] = useState<'cash' | 'online'>('cash');
  const [err, setErr] = useState('');

  const [photos, setPhotos] = useState<{ id: string; dataUrl: string; w: number; h: number; bytes: number }[]>([]);
  const [photoErr, setPhotoErr] = useState('');
  const [busy, setBusy] = useState(false);

  const [geo, setGeo] = useState<Geo | null>(null);
  const [geoErr, setGeoErr] = useState('');
  const [geoBusy, setGeoBusy] = useState(false);

  async function onPick(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;
    setPhotoErr('');
    const room = MAX_PHOTOS - photos.length;
    if (room <= 0) {
      setPhotoErr(t('You can attach up to 4 photos.', '\u0623\u0642\u0635\u0649 \u0639\u062f\u062f 4 \u0635\u0648\u0631.'));
      return;
    }
    const take = files.slice(0, room);
    if (files.length > room) setPhotoErr(t('You can attach up to 4 photos.', '\u0623\u0642\u0635\u0649 \u0639\u062f\u062f 4 \u0635\u0648\u0631.'));
    setBusy(true);
    const added: { id: string; dataUrl: string; w: number; h: number; bytes: number }[] = [];
    for (const f of take) {
      try {
        const c = await P.compressImage(f);
        added.push({ id: P.newPhotoId(), dataUrl: c.dataUrl, w: c.w, h: c.h, bytes: c.bytes });
      } catch (er) {
        setPhotoErr(t('One of the photos could not be read.', '\u0635\u0648\u0631\u0629 \u0645\u0646\u0647\u0645 \u0645\u0642\u062f\u0631\u062a\u0634 \u062a\u062a\u0642\u0631\u0623.'));
      }
    }
    setPhotos((prev) => [...prev, ...added]);
    setBusy(false);
  }

  function useLocation() {
    setGeoErr('');
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoErr(t('This browser has no location service.', '\u0627\u0644\u0645\u062a\u0635\u0641\u062d \u062f\u0647 \u0645\u0641\u064a\u0647\u0648\u0634 \u062e\u062f\u0645\u0629 \u0645\u0648\u0642\u0639.'));
      return;
    }
    setGeoBusy(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGeoBusy(false);
        setGeo({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
          acc: Math.round(pos.coords.accuracy),
        });
      },
      (e) => {
        setGeoBusy(false);
        setGeoErr(
          e && e.code === 1
            ? t(
                'Location permission was denied. You can still send the request with the address you typed.',
                '\u0627\u0644\u0645\u0648\u0642\u0639 \u0645\u0631\u0641\u0648\u0636. \u062a\u0642\u062f\u0631 \u062a\u0628\u0639\u062a \u0627\u0644\u0637\u0644\u0628 \u0628\u0627\u0644\u0639\u0646\u0648\u0627\u0646 \u0627\u0644\u0644\u064a \u0643\u062a\u0628\u062a\u0647.'
              )
            : t(
                'Could not get your location. You can still send the request with the address you typed.',
                '\u0645\u0642\u062f\u0631\u062a\u0634 \u0623\u062c\u064a\u0628 \u0645\u0648\u0642\u0639\u0643. \u062a\u0642\u062f\u0631 \u062a\u0628\u0639\u062a \u0627\u0644\u0637\u0644\u0628 \u0628\u0627\u0644\u0639\u0646\u0648\u0627\u0646.'
              )
        );
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 }
    );
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const res = await S.createRequest({ category, description, address, urgency, pay, geo: geo || undefined, photos: [] });
    if (!res.ok) {
      setErr(res.error || 'error');
      return;
    }
    const id = res.id as string;
    if (photos.length) {
      const ids: string[] = [];
      for (const p of photos) {
        try {
          ids.push(await P.uploadPhoto(p.dataUrl, id, 'request'));
        } catch (er) {
          setPhotoErr(t('Some photos could not be saved on this device.', '\u0628\u0639\u0636 \u0627\u0644\u0635\u0648\u0631 \u0645\u0642\u062f\u0631\u062a\u0634 \u062a\u062a\u062d\u0641\u0638 \u0639\u0644\u0649 \u0627\u0644\u062c\u0647\u0627\u0632.'));
        }
      }
      if (ids.length) await S.addRequestPhotos(id, ids);
    }
    navigate('/customer/r/' + id);
  }

  const msg =
    err === 'category'
      ? t('Pick a category.', 'اختار نوع الخدمة.')
      : err === 'description'
      ? t('Describe the problem in a few words.', 'اوصف المشكلة بكلمتين.')
      : err === 'address'
      ? t('Add the address.', 'اكتب العنوان.')
      : '';

  return (
    <div className="wrap">
      <div className="pagehead">
        <div className="grow">
          <h1 className="h1">{t('New request', 'طلب جديد')}</h1>
          <p className="muted">
            {t('Tell us what needs fixing and where.', 'قولنا إيه اللي محتاج يتصلح وفين.')}
          </p>
        </div>
      </div>

      <form className="card pad" onSubmit={submit} noValidate>
        {msg && <div className="alert err">{msg}</div>}

        <div className="field">
          <label className="lab">{t('Service', 'الخدمة')}</label>
          <div className="chips">
            {CATEGORIES.map((c) => (
              <button
                type="button"
                key={c.key}
                className={'chip' + (category === c.key ? ' on' : '')}
                onClick={() => setCategory(c.key)}
              >
                {lang2(c)}
              </button>
            ))}
          </div>
        </div>

        <div className="field">
          <label className="lab" htmlFor="desc">
            {t('What is the problem?', 'المشكلة إيه؟')}
          </label>
          <textarea
            id="desc"
            className="inp"
            value={description}
            placeholder={t('Kitchen tap is leaking under the sink.', 'الحنفية في المطبخ بتنقط تحت الحوض.')}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        <div className="field">
          <label className="lab" htmlFor="addr">
            {t('Address', 'العنوان')}
          </label>
          <input
            id="addr"
            className="inp"
            value={address}
            placeholder={t('Area, street, building', 'المنطقة، الشارع، العمارة')}
            onChange={(e) => setAddress(e.target.value)}
          />
        </div>

        <div className="field">
          <label className="lab">{t('When?', 'امتى؟')}</label>
          <div className="chips">
            {URGENCIES.map((u) => (
              <button
                type="button"
                key={u.key}
                className={'chip' + (urgency === u.key ? ' on' : '')}
                onClick={() => setUrgency(u.key)}
              >
                {getLang() === 'ar' ? u.ar : u.en}
              </button>
            ))}
          </div>
        </div>

        <div className="field">
          <label className="lab">{t('How will you pay?', 'هتدفع إزاي؟')}</label>
          <div className="chips">
            <button
              type="button"
              className={'chip' + (pay === 'cash' ? ' on' : '')}
              onClick={() => setPay('cash')}
            >
              {t('Cash on completion', 'كاش بعد ما يخلص')}
            </button>
            <button
              type="button"
              className={'chip' + (pay === 'online' ? ' on' : '')}
              onClick={() => setPay('online')}
            >
              {t('Online', 'أونلاين')}
            </button>
          </div>
          {pay === 'online' && (
            <p className="muted" style={{ marginTop: 8 }}>
              {t(
                'Online payment is not connected in this build. The technician marks the money received when you pay.',
                'الدفع الأونلاين مش متوصل في النسخة دي. الفني بيأكد الاستلام بعد ما تدفع.'
              )}
            </p>
          )}
        </div>

        <div className="field">
          <label className="lab">{t('Photos (optional)', 'صور (اختياري)')}</label>
          {photoErr && <div className="alert err">{photoErr}</div>}
          {photos.length > 0 && (
            <div className="thumbs">
              {photos.map((p) => (
                <div className="thumb" key={p.id}>
                  <img src={p.dataUrl} alt="" />
                  <button
                    type="button"
                    className="thumbx"
                    aria-label={t('Remove photo', 'شيل الصورة')}
                    onClick={() => setPhotos((prev) => prev.filter((x) => x.id !== p.id))}
                  >
                    x
                  </button>
                </div>
              ))}
            </div>
          )}
          {photos.length < MAX_PHOTOS && (
            <label className={'btn ghost sm filebtn' + (busy ? ' busy' : '')}>
              {busy ? t('Preparing photos...', 'بجهز الصور...') : t('Add photos', 'ضيف صور')}
              <input type="file" accept="image/*" multiple onChange={onPick} disabled={busy} />
            </label>
          )}
          <p className="muted" style={{ marginTop: 8 }}>
            {t('Up to 4 photos, taken with the camera or picked from the gallery.', 'أقصى 4 صور، من الكاميرا أو من المعرض.')}
          </p>
        </div>

        <div className="field">
          <label className="lab">{t('Location (optional)', 'الموقع (اختياري)')}</label>
          {geo ? (
            <div>
              <p className="muted" dir="ltr">
                {coordsText(geo)}
              </p>
              <iframe className="mapmini" title="map" src={osmEmbed(geo)} loading="lazy" />
              <div className="btnrow" style={{ marginTop: 8 }}>
                <button
                  type="button"
                  className="btn ghost sm"
                  onClick={() => {
                    setGeo(null);
                    setGeoErr('');
                  }}
                >
                  {t('Remove location', 'شيل الموقع')}
                </button>
              </div>
            </div>
          ) : (
            <div>
              <button type="button" className="btn ghost sm" onClick={useLocation} disabled={geoBusy}>
                {geoBusy ? t('Getting your location...', 'بجيب موقعك...') : t('Use my location', 'استخدم موقعي')}
              </button>
              {geoErr && (
                <p className="muted" style={{ marginTop: 8 }}>
                  {geoErr}
                </p>
              )}
              <p className="muted" style={{ marginTop: 8 }}>
                {t(
                  'Optional. The address you typed is enough if location is off.',
                  'اختياري. العنوان اللي كتبته كفاية لو الموقع مقفول.'
                )}
              </p>
            </div>
          )}
        </div>

        <div className="btnrow" style={{ marginTop: 20 }}>
          <button className="btn ghost" type="button" onClick={() => navigate('/customer')}>
            {t('Cancel', 'إلغاء')}
          </button>
          <button className="btn" type="submit" disabled={busy}>
            {t('Send request', 'أرسل الطلب')}
          </button>
        </div>
      </form>
    </div>
  );
}

function lang2(c: { en: string; ar: string }) {
  return getLang() === 'ar' ? c.ar : c.en;
}

/* ---------- request detail (all roles) ---------- */

export function RequestView({
  r,
  user,
  navigate,
}: {
  r: S.Req;
  user: S.User;
  navigate: (p: string) => void;
}) {
  useDB();
  const lang = useLang();
  const [msg, setMsg] = useState('');
  const [imgs, setImgs] = useState<P.Photo[]>([]);
  const [zoom, setZoom] = useState<P.Photo | null>(null);
  const [before, setBefore] = useState<P.Photo[]>([]);
  const [after, setAfter] = useState<P.Photo[]>([]);
  const [prompt, setPrompt] = useState<'' | 'before' | 'after'>('');
  const [picked, setPicked] = useState<{ id: string; dataUrl: string; w: number; h: number; bytes: number }[]>([]);
  const [pbusy, setPbusy] = useState(false);
  const [skipAsk, setSkipAsk] = useState(false);
  const [quotePrice, setQuotePrice] = useState('');
  const [quoteNote, setQuoteNote] = useState('');
  const [stars, setStars] = useState(0);
  const [rateNote, setRateNote] = useState('');
  const [chatText, setChatText] = useState('');
  const [cancelAsk, setCancelAsk] = useState(false);
  const [cancelWhy, setCancelWhy] = useState('');
  const [editOpen, setEditOpen] = useState(false);
  const [okMsg, setOkMsg] = useState('');
  const [eCat, setECat] = useState(r.category);
  const [eDesc, setEDesc] = useState(r.description);
  const [eAddr, setEAddr] = useState(r.address);
  const [eUrg, setEUrg] = useState(r.urgency);
  const beforeKey = (r.beforePhotos || []).join(',');
  const afterKey = (r.afterPhotos || []).join(',');
  const photoKey = (r.photos || []).join(',');
  useEffect(() => {
    let alive = true;
    const ids = r.photos || [];
    if (ids.length) {
      P.getPhotos(ids).then((list) => {
        if (alive) setImgs(list);
      });
    } else {
      setImgs([]);
    }
    return () => {
      alive = false;
    };
  }, [r.id, photoKey]);
  useEffect(() => {
    let alive = true;
    const b = r.beforePhotos || [];
    const a = r.afterPhotos || [];
    if (b.length) P.getPhotos(b).then((l) => alive && setBefore(l));
    else setBefore([]);
    if (a.length) P.getPhotos(a).then((l) => alive && setAfter(l));
    else setAfter([]);
    return () => {
      alive = false;
    };
  }, [r.id, beforeKey, afterKey]);
  const tech = S.userById(r.technicianId);
  const customer = S.userById(r.customerId);

  const isTech = user.role === 'technician';
  const isAdmin = user.role === 'admin';
  const isOwner = user.role === 'customer' && r.customerId === user.id;
  const canEdit = isOwner && r.status === 'open';
  const mineTech = isTech && r.technicianId === user.id;
  const canChat = !!r.technicianId && (isOwner || mineTech || isAdmin);

  async function act(fn: () => Promise<{ ok: boolean; error?: string }>, back: string) {
    const res = await fn();
    if (!res.ok) setMsg(t('That action is not allowed now.', 'الإجراء ده مش متاح دلوقتي.'));
    else if (back) navigate(back);
  }

  function openEdit() {
    setMsg('');
    setOkMsg('');
    setECat(r.category);
    setEDesc(r.description);
    setEAddr(r.address);
    setEUrg(r.urgency);
    setEditOpen(true);
  }

  async function saveEdit(e: FormEvent) {
    e.preventDefault();
    setMsg('');
    setOkMsg('');
    const res = await S.editRequest(r.id, {
      category: eCat,
      description: eDesc,
      address: eAddr,
      urgency: eUrg,
    });
    if (!res.ok) {
      setMsg(
        res.error === 'category'
          ? t('Pick a category.', 'اختار نوع الخدمة.')
          : res.error === 'description'
          ? t('Describe the problem in a few words.', 'اوصف المشكلة بكلمتين.')
          : res.error === 'address'
          ? t('Add the address.', 'اكتب العنوان.')
          : t('That action is not allowed now.', 'الإجراء ده مش متاح دلوقتي.')
      );
      return;
    }
    setEditOpen(false);
    setOkMsg(t('Request updated.', 'الطلب اتعدّل.'));
  }

  async function sendQuote() {
    setMsg('');
    const res = await S.quoteRequest(r.id, Number(quotePrice), quoteNote);
    if (!res.ok) {
      setMsg(
        res.error === 'price'
          ? t('Enter your price in Egyptian pounds.', 'اكتب سعرك بالجنيه.')
          : t('That action is not allowed now.', 'الإجراء ده مش متاح دلوقتي.')
      );
      return;
    }
    setQuotePrice('');
    setQuoteNote('');
  }

  async function rateTech() {
    setMsg('');
    if (!stars) {
      setMsg(t('Pick a star rating first.', 'اختار النجوم الأول.'));
      return;
    }
    const res = await S.rateTechnician(r.id, stars, rateNote);
    if (!res.ok) {
      setMsg(t('That action is not allowed now.', 'الإجراء ده مش متاح دلوقتي.'));
      return;
    }
    setStars(0);
    setRateNote('');
  }

  async function rateCust() {
    setMsg('');
    if (!stars) {
      setMsg(t('Pick a star rating first.', 'اختار النجوم الأول.'));
      return;
    }
    const res = await S.rateCustomer(r.id, stars, rateNote);
    if (!res.ok) {
      setMsg(t('That action is not allowed now.', 'الإجراء ده مش متاح دلوقتي.'));
      return;
    }
    setStars(0);
    setRateNote('');
  }

  async function sendMsg(e: FormEvent) {
    e.preventDefault();
    setMsg('');
    const res = await S.sendMessage(r.id, chatText);
    if (!res.ok) {
      setMsg(
        res.error === 'empty'
          ? t('Write a message first.', 'اكتب رسالة الأول.')
          : t('That action is not allowed now.', 'الإجراء ده مش متاح دلوقتي.')
      );
      return;
    }
    setChatText('');
  }

  function openPrompt(which: 'before' | 'after') {
    setMsg('');
    setPicked([]);
    setSkipAsk(false);
    setPrompt(which);
  }

  async function pickJobPhotos(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;
    setPbusy(true);
    const added: { id: string; dataUrl: string; w: number; h: number; bytes: number }[] = [];
    for (const f of files.slice(0, 3)) {
      try {
        const c = await P.compressImage(f);
        added.push({ id: P.newPhotoId(), dataUrl: c.dataUrl, w: c.w, h: c.h, bytes: c.bytes });
      } catch (er) {
        setMsg(t('That photo could not be read.', 'الصورة دي مقدرتش تتقرأ.'));
      }
    }
    setPicked((prev) => [...prev, ...added]);
    setPbusy(false);
  }

  async function storePicked(kind: 'before' | 'after') {
    const ids: string[] = [];
    for (const p of picked) {
      try {
        ids.push(await P.uploadPhoto(p.dataUrl, r.id, kind));
        ids.push(p.id);
      } catch (er) {
        setMsg(t('That photo could not be saved on this device.', 'الصورة مقدرتش تتحفظ على الجهاز.'));
      }
    }
    if (ids.length) S.addJobPhoto(r.id, kind, ids);
    return ids.length;
  }

  async function startJob(withPhoto: boolean) {
    if (withPhoto) {
      const n = await storePicked('before');
      if (!n) {
        setMsg(t('Pick a photo first, or start without one.', 'اختار صورة الأول، أو ابدأ من غيرها.'));
        return;
      }
    } else {
      S.noteJob(r.id, 'before_skipped');
    }
    const res = await S.updateStatus(r.id, 'in_progress');
    if (!res.ok) setMsg(t('That action is not allowed now.', 'الإجراء ده مش متاح دلوقتي.'));
    setPrompt('');
    setPicked([]);
    setSkipAsk(false);
  }

  async function finishJob(withPhoto: boolean) {
    if (withPhoto) {
      const n = await storePicked('after');
      if (!n) {
        setMsg(t('Pick a photo first, or finish without one.', 'اختار صورة الأول، أو خلّص من غيرها.'));
        return;
      }
    } else {
      S.noteJob(r.id, 'after_skipped');
    }
    const res = await S.updateStatus(r.id, 'done');
    if (!res.ok) setMsg(t('That action is not allowed now.', 'الإجراء ده مش متاح دلوقتي.'));
    setPrompt('');
    setPicked([]);
    setSkipAsk(false);
  }

  return (
    <div className="wrap">
      <button className="iconbtn" onClick={() => navigate(isTech ? '/technician' : isAdmin ? '/admin' : '/customer')}>
        {t('Back', 'رجوع')}
      </button>

      <div className="pagehead" style={{ marginTop: 14 }}>
        <div className="grow">
          <p className="muted" style={{ marginBottom: 4 }}>
            <span className="code">{r.code}</span> · {S.fmtDate(r.createdAt, lang)}
          </p>
          <h1 className="h1">{catLabel(r.category)}</h1>
        </div>
        <StatusPill s={r.status} />
      </div>

      {msg && <div className="alert err">{msg}</div>}
      {okMsg && <div className="alert ok">{okMsg}</div>}

      <div className="card pad">
        {canEdit && !editOpen && (
          <div className="sechead">
            <span className="lab">{t('Request details', 'تفاصيل الطلب')}</span>
            <button className="btn ghost sm" onClick={openEdit}>
              {t('Edit request', 'عدّل الطلب')}
            </button>
          </div>
        )}
        {editOpen ? (
          <form onSubmit={saveEdit} noValidate>
            <div className="field">
              <label className="lab">{t('Service', 'الخدمة')}</label>
              <div className="chips">
                {CATEGORIES.map((c) => (
                  <button
                    type="button"
                    key={c.key}
                    className={'chip' + (eCat === c.key ? ' on' : '')}
                    onClick={() => setECat(c.key)}
                  >
                    {lang2(c)}
                  </button>
                ))}
              </div>
            </div>
            <div className="field">
              <label className="lab" htmlFor="edit-desc">
                {t('What is the problem?', 'المشكلة إيه؟')}
              </label>
              <textarea
                id="edit-desc"
                className="inp"
                value={eDesc}
                onChange={(e) => setEDesc(e.target.value)}
                dir="auto"
              />
            </div>
            <div className="field">
              <label className="lab" htmlFor="edit-addr">
                {t('Address', 'العنوان')}
              </label>
              <input
                id="edit-addr"
                className="inp"
                value={eAddr}
                onChange={(e) => setEAddr(e.target.value)}
                dir="auto"
              />
            </div>
            <div className="field">
              <label className="lab">{t('When?', 'امتى؟')}</label>
              <div className="chips">
                {URGENCIES.map((u) => (
                  <button
                    type="button"
                    key={u.key}
                    className={'chip' + (eUrg === u.key ? ' on' : '')}
                    onClick={() => setEUrg(u.key)}
                  >
                    {lang2(u)}
                  </button>
                ))}
              </div>
            </div>
            <div className="btnrow" style={{ marginTop: 16 }}>
              <button className="btn" type="submit">
                {t('Save changes', 'حفظ التعديلات')}
              </button>
              <button
                className="btn ghost"
                type="button"
                onClick={() => {
                  setEditOpen(false);
                  setMsg('');
                }}
              >
                {t('Cancel', 'إلغاء')}
              </button>
            </div>
          </form>
        ) : (
        <dl className="kv">
          <div>
            <dt>{t('Problem', 'المشكلة')}</dt>
            <dd dir="auto">{r.description}</dd>
          </div>
          <div>
            <dt>{t('Address', 'العنوان')}</dt>
            <dd dir="auto">{r.address}</dd>
          </div>
          <div>
            <dt>{t('When', 'الوقت')}</dt>
            <dd>{urgLabel(r.urgency)}</dd>
          </div>
          <div>
            <dt>{t('Customer', 'العميل')}</dt>
            <dd>
              {customer ? customer.name : '-'}
              {customer ? ' · ' + customer.phone : ''}
              {customer && (
                <>
                  {' '}
                  <RatingLine userId={customer.id} />
                </>
              )}
            </dd>
          </div>
          <div>
            <dt>{t('Technician', 'الفني')}</dt>
            <dd>
              {tech ? tech.name : t('Not assigned yet', 'لسه متعينش')}
              {tech && tech.verified && <VerifiedBadge />}
              {tech ? ' · ' + tech.phone : ''}
              {tech && (
                <>
                  {' '}
                  <RatingLine userId={tech.id} />
                </>
              )}
            </dd>
          </div>
        </dl>
        )}
      </div>

      {r.price !== undefined && (
        <div className="card pad" style={{ marginTop: 14 }}>
          <h2 className="h2" style={{ marginTop: 0 }}>
            {t('Price quote', 'عرض السعر')}
          </h2>
          <div className="pricebox">
            <span className="amount">{r.price} EGP</span>
            {tech && <span className="muted">{t('from ', 'من ') + tech.name}</span>}
          </div>
          {r.priceNote && (
            <p className="muted" dir="auto" style={{ marginTop: 6 }}>
              {r.priceNote}
            </p>
          )}
          <p className="muted" style={{ marginTop: 8 }}>
            {r.status === 'quoted'
              ? isOwner
                ? t('Approve this price before the technician starts.', 'وافق على السعر ده قبل ما الفني يبدأ.')
                : t('Waiting for the customer to approve this price.', 'مستنيين العميل يوافق على السعر.')
              : t('The customer approved this price.', 'العميل وافق على السعر.')}
          </p>
          {isOwner && r.status === 'quoted' && (
            <div className="btnrow" style={{ marginTop: 12 }}>
              <button className="btn" onClick={() => act(async () => S.approveQuote(r.id), '')}>
                {t('Approve price', 'وافق على السعر')}
              </button>
              <button className="btn ghost" onClick={() => act(async () => S.declineQuote(r.id), '')}>
                {t('Decline price', 'ارفض السعر')}
              </button>
            </div>
          )}
        </div>
      )}

      {canChat && (
        <div className="card pad" style={{ marginTop: 14 }}>
          <h2 className="h2" style={{ marginTop: 0 }}>
            {t('Conversation', 'المحادثة')}
          </h2>
          <p className="muted">
            {isAdmin
              ? t('Messages between the customer and the technician.', 'الرسايل بين العميل والفني.')
              : t('Talk to the other side about this job.', 'اتكلم مع الطرف التاني بخصوص الشغل ده.')}
          </p>
          <div className="thread">
            {(r.msgs || []).length === 0 ? (
              <p className="muted">{t('No messages yet.', 'لسه مفيش رسايل.')}</p>
            ) : (
              (r.msgs || []).map((m) => (
                <div key={m.id} className={'bubble' + (m.by === user.id ? ' me' : '')}>
                  <div className="btext" dir="auto">
                    {m.text}
                  </div>
                  <div className="bmeta">
                    {m.name} · {S.fmtDate(m.at, lang)}
                  </div>
                </div>
              ))
            )}
          </div>
          {!isAdmin && (
            <form onSubmit={sendMsg}>
              <div className="field">
                <label className="lab" htmlFor="chat-inp">
                  {t('Message', 'الرسالة')}
                </label>
                <input
                  id="chat-inp"
                  className="inp"
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                  dir="auto"
                  placeholder={t('Write a message...', 'اكتب رسالة...')}
                />
              </div>
              <div className="btnrow" style={{ marginTop: 10 }}>
                <button className="btn" type="submit">
                  {t('Send', 'ابعت')}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {isTech && r.status === 'open' && !user.verified && (
        <div className="card pad" style={{ marginTop: 14 }}>
          <h2 className="h2" style={{ marginTop: 0 }}>
            {t('Waiting for admin approval', 'مستني موافقة الإدارة')}
          </h2>
          <p className="muted">
            {t(
              'An admin has to verify your account before you can quote on jobs.',
              'الإدارة لازم توثّق حسابك قبل ما تقدر تحدد سعر على طلب.'
            )}
          </p>
        </div>
      )}

      {isTech && r.status === 'open' && user.verified && (
        <div className="card pad" style={{ marginTop: 14 }}>
          <h2 className="h2" style={{ marginTop: 0 }}>
            {t('Your price for this job', 'سعرك للشغل ده')}
          </h2>
          <p className="muted">
            {t(
              'Enter your price. The customer sees it and approves before you start.',
              'اكتب سعرك. العميل بيشوفه وبيوافق قبل ما تبدأ.'
            )}
          </p>
          <div className="field">
            <label className="lab" htmlFor="q-price">
              {t('Price (EGP)', 'السعر (جنيه)')}
            </label>
            <input
              id="q-price"
              className="inp"
              value={quotePrice}
              onChange={(e) => setQuotePrice(e.target.value)}
              inputMode="numeric"
              dir="ltr"
              placeholder="0"
            />
          </div>
          <div className="field">
            <label className="lab" htmlFor="q-note">
              {t('Note (optional)', 'ملاحظة (اختياري)')}
            </label>
            <input
              id="q-note"
              className="inp"
              value={quoteNote}
              onChange={(e) => setQuoteNote(e.target.value)}
              dir="auto"
              placeholder={t('Parts included, visit time...', 'شامل القطع، وقت الزيارة...')}
            />
          </div>
          <div className="btnrow" style={{ marginTop: 14 }}>
            <button className="btn" onClick={sendQuote}>
              {t('Send price', 'ابعت السعر')}
            </button>
          </div>
        </div>
      )}

      <div className="card pad" style={{ marginTop: 14 }}>
        <h2 className="h2" style={{ marginTop: 0 }}>
          {t('Payment', 'الدفع')}
        </h2>
        <p className="muted">
          {r.pay === 'online' ? t('Online payment', 'دفع أونلاين') : t('Cash on completion', 'كاش بعد ما يخلص')}
        </p>
        <p>
          <b>{r.paid ? t('Payment received', 'الفلوس اتقبضت') : t('Not paid yet', 'لسه متدفعش')}</b>
        </p>
        {mineTech && (r.status === 'done' || r.status === 'rated') && !r.paid && (
          <div className="btnrow" style={{ marginTop: 10 }}>
            <button className="btn sm" onClick={() => S.markPaid(r.id, true)}>
              {t('Mark payment received', 'أكد استلام الفلوس')}
            </button>
          </div>
        )}
      </div>

      {isOwner && tech && (
        <div className="btnrow" style={{ marginTop: 12 }}>
          <button className="btn ghost sm" onClick={() => S.toggleFav(tech.id)}>
            {S.isFav(tech.id) ? t('Remove from favourites', 'شيله من المفضلة') : t('Add to favourites', 'ضيفه للمفضلة')}
          </button>
          <button className="btn ghost sm" onClick={() => navigate('/tech/' + tech.id)}>
            {t('View technician profile', 'شوف حساب الفني')}
          </button>
        </div>
      )}

      {imgs.length > 0 && (
        <div className="card pad" style={{ marginTop: 14 }}>
          <h2 className="h2" style={{ marginTop: 0 }}>
            {t('Photos', 'الصور')}
          </h2>
          <div className="thumbs">
            {imgs.map((p) => (
              <button type="button" className="thumb" key={p.id} onClick={() => setZoom(p)}>
                <img src={p.dataUrl} alt="" />
              </button>
            ))}
          </div>
        </div>
      )}

      {r.geo && (
        <div className="card pad" style={{ marginTop: 14 }}>
          <h2 className="h2" style={{ marginTop: 0 }}>
            {t('Location', 'الموقع')}
          </h2>
          <p className="muted" dir="ltr">
            {coordsText(r.geo)}
          </p>
          <iframe className="mapmini" title="map" src={osmEmbed(r.geo)} loading="lazy" />
          <div className="btnrow" style={{ marginTop: 10 }}>
            <a className="btn ghost sm" href={gmaps(r.geo)} target="_blank" rel="noopener noreferrer">
              {t('Open in maps', 'افتح في الخرائط')}
            </a>
          </div>
        </div>
      )}

      {zoom && (
        <div className="lightbox" onClick={() => setZoom(null)}>
          <img src={zoom.dataUrl} alt="" />
          <button
            type="button"
            className="iconbtn lightclose"
            onClick={() => setZoom(null)}
            aria-label={t('Close', 'قفل')}
          >
            {t('Close', 'قفل')}
          </button>
        </div>
      )}

      <div className="btnrow" style={{ marginTop: 14 }}>
        {mineTech && r.status === 'approved' && (
          <button className="btn coral" onClick={() => openPrompt('before')}>
            {t('Start job', 'ابدأ الشغل')}
          </button>
        )}
        {mineTech && r.status === 'in_progress' && (
          <button className="btn" onClick={() => openPrompt('after')}>
            {t('Mark as done', 'خلصت الشغل')}
          </button>
        )}
        {(isOwner || isAdmin) && (r.status === 'open' || r.status === 'quoted' || r.status === 'approved' || r.status === 'in_progress') && (
          <button className="btn ghost" onClick={() => setCancelAsk(true)}>
            {t('Cancel request', 'إلغاء الطلب')}
          </button>
        )}
        {mineTech && (r.status === 'approved' || r.status === 'in_progress') && (
          <button className="btn ghost" onClick={() => setCancelAsk(true)}>
            {t('Cancel this job', 'إلغاء الشغل')}
          </button>
        )}
        {isAdmin && (
          <button className="btn ghost" onClick={() => downloadRequestPdf(r)}>
            {t('Download PDF', 'تحميل PDF')}
          </button>
        )}
      </div>

      {cancelAsk && (
        <div className="card pad" style={{ marginTop: 14 }}>
          <h2 className="h2" style={{ marginTop: 0 }}>
            {mineTech ? t('Cancel this job?', 'تلغي الشغل ده؟') : t('Cancel this request?', 'تلغي الطلب ده؟')}
          </h2>
          <p className="muted">
            {mineTech
              ? t(
                  'Tell the customer why you cannot do this job. The request closes and the customer sees your reason.',
                  'قول للعميل ليه مش هتقدر تعمل الشغل. الطلب هيتقفل والعميل هيشوف سببك.'
                )
              : t(
                  'Tell us why, so the technician knows. The request closes and cannot be reopened.',
                  'قولنا السبب عشان الفني يعرف. الطلب هيتقفل ومش هيرجع تاني.'
                )}
          </p>
          <div className="field">
            <label className="lab" htmlFor="cancel-why">
              {t('Reason', 'السبب')}
            </label>
            <input
              id="cancel-why"
              className="inp"
              value={cancelWhy}
              onChange={(e) => setCancelWhy(e.target.value)}
              dir="auto"
              placeholder={
                mineTech
                  ? t('Parts not available, cannot reach the customer...', 'القطع مش متاحة، مش قادر أوصل للعميل...')
                  : t('No longer needed, found someone else...', 'مش محتاجه خلاص، لقيت حد تاني...')
              }
            />
          </div>
          <div className="btnrow" style={{ marginTop: 12 }}>
            <button
              className="btn danger"
              onClick={() =>
                act(async () => S.cancelRequest(r.id, cancelWhy), isAdmin ? '/admin' : isTech ? '/technician' : '/customer')
              }
            >
              {t('Yes, cancel it', 'أيوة الغي الطلب')}
            </button>
            <button className="btn ghost" onClick={() => setCancelAsk(false)}>
              {t('Keep it', 'سيبها زي ما هي')}
            </button>
          </div>
        </div>
      )}

      {isOwner && (r.status === 'done' || r.status === 'rated') && !r.customerRating && (
        <div className="card pad" style={{ marginTop: 14 }}>
          <h2 className="h2" style={{ marginTop: 0 }}>
            {t('Rate the technician', 'قيّم الفني')}
          </h2>
          <p className="muted">
            {t('How was the work? Your rating shows on the technician profile.', 'الشغل كان إزاي؟ تقييمك بيظهر على حساب الفني.')}
          </p>
          <StarPick value={stars} onChange={setStars} />
          <div className="field" style={{ marginTop: 10 }}>
            <label className="lab" htmlFor="rate-note">
              {t('Comment (optional)', 'تعليق (اختياري)')}
            </label>
            <input
              id="rate-note"
              className="inp"
              value={rateNote}
              onChange={(e) => setRateNote(e.target.value)}
              dir="auto"
            />
          </div>
          <div className="btnrow" style={{ marginTop: 12 }}>
            <button className="btn" onClick={rateTech}>
              {t('Send rating', 'ابعت التقييم')}
            </button>
          </div>
        </div>
      )}

      {mineTech && (r.status === 'done' || r.status === 'rated') && !r.techRating && (
        <div className="card pad" style={{ marginTop: 14 }}>
          <h2 className="h2" style={{ marginTop: 0 }}>
            {t('Rate the customer', 'قيّم العميل')}
          </h2>
          <p className="muted">
            {t('How was the customer? Your rating shows on their account.', 'العميل كان إزاي؟ تقييمك بيظهر على حسابه.')}
          </p>
          <StarPick value={stars} onChange={setStars} />
          <div className="field" style={{ marginTop: 10 }}>
            <label className="lab" htmlFor="rate-note2">
              {t('Comment (optional)', 'تعليق (اختياري)')}
            </label>
            <input
              id="rate-note2"
              className="inp"
              value={rateNote}
              onChange={(e) => setRateNote(e.target.value)}
              dir="auto"
            />
          </div>
          <div className="btnrow" style={{ marginTop: 12 }}>
            <button className="btn" onClick={rateCust}>
              {t('Send rating', 'ابعت التقييم')}
            </button>
          </div>
        </div>
      )}

      {isOwner && r.customerRating && (
        <p className="muted" style={{ marginTop: 12 }}>
          {t('You rated the technician ', 'إنت قيّمت الفني ') + r.customerRating.stars + '/5'}
          {r.customerRating.comment ? ' · ' + r.customerRating.comment : ''}
        </p>
      )}
      {mineTech && r.techRating && (
        <p className="muted" style={{ marginTop: 12 }}>
          {t('You rated the customer ', 'إنت قيّمت العميل ') + r.techRating.stars + '/5'}
          {r.techRating.comment ? ' · ' + r.techRating.comment : ''}
        </p>
      )}

      {prompt && (
        <div className="card pad" style={{ marginTop: 14 }}>
          <h2 className="h2" style={{ marginTop: 0 }}>
            {prompt === 'before' ? t('Photo before you start', 'صورة قبل ما تبدأ') : t('Photo of the finished work', 'صورة بعد ما تخلص')}
          </h2>
          <p className="muted">
            {prompt === 'before'
              ? t(
                  'Take a photo of the problem before you start, so the customer sees what you found.',
                  'صوّر المشكلة قبل ما تبدأ، عشان العميل يشوف إيه اللي كان.'
                )
              : t(
                  'Take a photo of the finished work before you close the job.',
                  'صوّر الشغل بعد ما تخلص قبل ما تقفل الطلب.'
                )}
          </p>
          {picked.length > 0 && (
            <div className="thumbs">
              {picked.map((p) => (
                <div className="thumb" key={p.id}>
                  <img src={p.dataUrl} alt="" />
                  <button
                    type="button"
                    className="thumbx"
                    aria-label={t('Remove photo', 'شيل الصورة')}
                    onClick={() => setPicked((prev) => prev.filter((x) => x.id !== p.id))}
                  >
                    x
                  </button>
                </div>
              ))}
            </div>
          )}
          <label className={'btn ghost sm filebtn' + (pbusy ? ' busy' : '')}>
            {pbusy
              ? t('Preparing...', 'بجهز...')
              : picked.length
              ? t('Add another photo', 'ضيف صورة تانية')
              : t('Add photo', 'ضيف صورة')}
            <input type="file" accept="image/*" onChange={pickJobPhotos} disabled={pbusy} />
          </label>
          <div className="btnrow" style={{ marginTop: 12 }}>
            <button
              className="btn"
              disabled={!picked.length || pbusy}
              onClick={() => (prompt === 'before' ? startJob(true) : finishJob(true))}
            >
              {prompt === 'before' ? t('Start job with this photo', 'ابدأ بالصورة دي') : t('Finish with this photo', 'خلّص بالصورة دي')}
            </button>
            <button
              className="btn ghost"
              onClick={() => (prompt === 'before' ? startJob(false) : skipAsk ? finishJob(false) : setSkipAsk(true))}
            >
              {prompt === 'before'
                ? t('Start without a photo', 'ابدأ من غير صورة')
                : skipAsk
                ? t('Yes, finish without a photo', 'أيوه، خلّص من غير صورة')
                : t('Finish without a photo', 'خلّص من غير صورة')}
            </button>
            <button
              className="btn ghost"
              onClick={() => {
                setPrompt('');
                setPicked([]);
                setSkipAsk(false);
              }}
            >
              {t('Cancel', 'إلغاء')}
            </button>
          </div>
          {skipAsk && prompt === 'after' && (
            <p className="muted" style={{ marginTop: 8 }}>
              {t(
                'No after photo yet. The customer will see the job closed without one.',
                'لسه مفيش صورة بعد الشغل. العميل هيلاقي الطلب مقفول من غير صورة.'
              )}
            </p>
          )}
        </div>
      )}

      {(before.length > 0 || after.length > 0) && (
        <div className="card pad" style={{ marginTop: 14 }}>
          <h2 className="h2" style={{ marginTop: 0 }}>
            {t('Job photos', 'صور الشغل')}
          </h2>
          {before.length > 0 && (
            <>
              <p className="lab">{t('Before', 'قبل')}</p>
              <div className="thumbs">
                {before.map((p) => (
                  <button type="button" className="thumb" key={p.id} onClick={() => setZoom(p)}>
                    <img src={p.dataUrl} alt="" />
                  </button>
                ))}
              </div>
            </>
          )}
          {after.length > 0 && (
            <>
              <p className="lab">{t('After', 'بعد')}</p>
              <div className="thumbs">
                {after.map((p) => (
                  <button type="button" className="thumb" key={p.id} onClick={() => setZoom(p)}>
                    <img src={p.dataUrl} alt="" />
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      <div className="section">
        <h2 className="h2">{t('History', 'السجل')}</h2>
        <div className="card">
          <Timeline events={r.events} />
        </div>
      </div>
    </div>
  );
}

/* ---------- technician ---------- */

export function TechnicianPage({
  user,
  sub,
  navigate,
}: {
  user: S.User;
  sub: string[];
  navigate: (p: string) => void;
}) {
  const db = useDB();
  const lang = useLang();

  if (sub[0] === 'r' && sub[1]) {
    const r = S.requestById(sub[1]);
    if (r && (r.status === 'open' || r.technicianId === user.id)) {
      return <RequestView r={r} user={user} navigate={navigate} />;
    }
    return (
      <div className="wrap">
        <p className="muted">{t('Request not found.', 'الطلب مش موجود.')}</p>
        <button className="btn alt sm" onClick={() => navigate('/technician')}>
          {t('Back', 'رجوع')}
        </button>
      </div>
    );
  }

  const open = db.requests.filter((r) => r.status === 'open' && S.requestMatchesTech(r, user.id));
  const mine = db.requests.filter((r) => r.technicianId === user.id);
  const active = mine.filter((r) => r.status === 'quoted' || r.status === 'approved' || r.status === 'in_progress');
  const done = mine.filter((r) => r.status === 'done' || r.status === 'rated');

  return (
    <div className="wrap">
      <div className="pagehead">
        <div className="grow">
          <h1 className="h1">{t('Requests near you', 'طلبات قريبة منك')}</h1>
          <p className="muted">
            {user.area ? user.area + ' · ' : ''}
            {t('Quote a price and take the job.', 'حدد سعرك وخد الشغل.')}
          </p>
          {S.techCats(user.id).length > 0 && (
            <p className="muted">
              {t('Showing only ', 'بتشوف بس ') +
                S.techCats(user.id).map((c) => catLabel(c)).join(' · ')}
            </p>
          )}
        </div>
      </div>

      {!user.verified && (
        <div className="alert err" style={{ marginBottom: 14 }}>
          {user.docs && user.docs.idCard && user.docs.criminal ? (
            <>
              <b>{t('Your documents were sent to the admin.', 'مستنداتك اتبعتت للإدارة.')}</b>
              <br />
              {t(
                'You can see requests now, but you cannot quote until an admin approves you.',
                'تقدر تشوف الطلبات دلوقتي، بس مش هتقدر تحدد سعر لحد ما الإدارة توافق عليك.'
              )}
            </>
          ) : (
            <>
              <b>{t('Your documents are not uploaded yet.', 'مستنداتك لسه مرفوعة.')}</b>
              <br />
              {t(
                'Upload your national ID photo and your criminal record from your account page. You cannot quote until an admin approves you.',
                'ارفع صورة البطاقة والفيش الجنائي من صفحة حسابك. مش هتقدر تحدد سعر لحد ما الإدارة توافق عليك.'
              )}
            </>
          )}
        </div>
      )}

      <div className="section">
        <h2 className="h2">{t('Open requests', 'طلبات مفتوحة')}</h2>
        {open.length === 0 ? (
          <Empty
            title={t('Nothing open right now', 'مفيش طلبات مفتوحة دلوقتي')}
            text={t('New customer requests appear here as soon as they are sent.', 'طلبات العملاء الجديدة بتظهر هنا أول ما تتبعت.')}
          />
        ) : (
          <div className="list">
            {open.map((r) => (
              <ReqCard key={r.id} r={r} onOpen={() => navigate('/technician/r/' + r.id)} />
            ))}
          </div>
        )}
      </div>

      <div className="section">
        <h2 className="h2">{t('My jobs', 'شغلي')}</h2>
        {active.length === 0 ? (
          <Empty title={t('No jobs in hand', 'مفيش شغل معاك')} text={t('Jobs you accept show up here.', 'الطلبات اللي بتقبلها بتظهر هنا.')} />
        ) : (
          <div className="list">
            {active.map((r) => (
              <ReqCard key={r.id} r={r} onOpen={() => navigate('/technician/r/' + r.id)} />
            ))}
          </div>
        )}
      </div>

      {done.length > 0 && (
        <div className="section">
          <h2 className="h2">{t('Completed', 'خلصت')}</h2>
          <div className="list">
            {done.map((r) => (
              <ReqCard key={r.id} r={r} onOpen={() => navigate('/technician/r/' + r.id)} />
            ))}
          </div>
        </div>
      )}
      <p className="muted" style={{ marginTop: 22 }}>
        {t('Signed in as ', 'مسجل كـ ')}
        {user.name} · {S.fmtDate(user.createdAt, lang)}
      </p>
      <SupportLink navigate={navigate} />
    </div>
  );
}

/* ---------- admin ---------- */

const FILTERS: (S.Status | 'all')[] = ['all', 'open', 'quoted', 'approved', 'in_progress', 'done', 'rated', 'cancelled'];

function IconDots() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <circle cx="5" cy="12" r="2" />
      <circle cx="12" cy="12" r="2" />
      <circle cx="19" cy="12" r="2" />
    </svg>
  );
}

/* Codes from the store and the backend RPC, turned into something a person can read.
   An unknown code is shown as it came, so a backend refusal is never hidden. */
function adminErr(code: string): string {
  if (code === 'exists') return t('This number already has an account.', 'الرقم ده عنده حساب بالفعل.');
  if (code === 'phone') return t('Enter a valid Egyptian mobile number.', 'اكتب رقم موبايل مصري صحيح.');
  if (code === 'password') return t('Password needs at least 6 characters.', 'كلمة السر لازم 6 حروف على الأقل.');
  if (code === 'name') return t('Enter the name.', 'اكتب اسم الأدمن.');
  if (code === 'nouser') return t('This account no longer exists.', 'الحساب ده مش موجود خلاص.');
  if (code === 'auth') return t('Only an admin can do this.', 'الإجراء ده للأدمن بس.');
  return code;
}

export function AdminPage({
  user,
  sub,
  navigate,
}: {
  user: S.User;
  sub: string[];
  navigate: (p: string) => void;
}) {
  const db = useDB();
  const lang = useLang();
  const [filter, setFilter] = useState<S.Status | 'all'>('all');
  const [q, setQ] = useState('');
  const [msg, setMsg] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [aName, setAName] = useState('');
  const [aPhone, setAPhone] = useState('');
  const [aPass, setAPass] = useState('');
  const [aBusy, setABusy] = useState(false);
  const [aErr, setAErr] = useState('');
  const [delId, setDelId] = useState('');
  const [delBusy, setDelBusy] = useState(false);
  const [delMsg, setDelMsg] = useState('');
  const [aDone, setADone] = useState<{ phone: string; pass: string } | null>(null);
  const [actId, setActId] = useState('');
  if (sub[0] === 'r' && sub[1]) {
    const r = S.requestById(sub[1]);
    if (r) return <RequestView r={r} user={user} navigate={navigate} />;
  }
  if (sub[0] === 'user' && sub[1]) {
    return <AdminUserPage id={sub[1]} navigate={navigate} />;
  }
  const tab = sub[0] === 'users' ? 'users' : 'requests';

  async function submitAdmin() {
    setABusy(true);
    setAErr('');
    const res = await S.adminAddAdmin({ name: aName, phone: aPhone, password: aPass });
    setABusy(false);
    if (!res.ok) {
      setAErr(adminErr(res.error || 'error'));
      return;
    }
    setAddOpen(false);
    setADone({ phone: res.phone || aPhone.replace(/[\s\-()]/g, ''), pass: aPass });
    setAName('');
    setAPhone('');
    setAPass('');
  }

  async function removeUser(id: string) {
    setDelBusy(true);
    setDelMsg('');
    const res = await S.adminDeleteUser(id);
    setDelBusy(false);
    if (!res.ok) {
      setDelMsg(adminErr(res.error || 'error'));
      return;
    }
    setDelId('');
  }

  const term = q.trim().toLowerCase();
  const byStatus = filter === 'all' ? db.requests : db.requests.filter((r) => r.status === filter);
  const reqs = term
    ? byStatus.filter((r) => {
        const c = S.userById(r.customerId);
        const tech = S.userById(r.technicianId);
        return [r.code, r.description, r.address, catLabel(r.category), statusLabel(r.status), c ? c.name : '', c ? c.phone : '', tech ? tech.name : '', tech ? tech.phone : '']
          .join(' ')
          .toLowerCase()
          .indexOf(term) >= 0;
      })
    : byStatus;
  const counts = {
    users: db.users.length,
    open: db.requests.filter((r) => r.status === 'open').length,
    active: db.requests.filter((r) => r.status === 'quoted' || r.status === 'approved' || r.status === 'in_progress').length,
    done: db.requests.filter((r) => r.status === 'done' || r.status === 'rated').length,
  };

  return (
    <div className="wrap wide">
      <div className="pagehead">
        <div className="grow">
          <h1 className="h1">{t('Platform admin', 'إدارة المنصة')}</h1>
          <p className="muted">
            {t('Every user and every request on Mehnty.', 'كل المستخدمين وكل الطلبات على مهنتي.')}
          </p>
        </div>
        <div className="btnrow">
          <span className="chip sm">
            {counts.users} {counts.users === 1 ? t('user', 'مستخدم') : t('users', 'مستخدمين')}
          </span>
          <span className="chip sm">{counts.open} {t('open', 'مفتوح')}</span>
          <span className="chip sm">{counts.active} {t('active', 'شغال')}</span>
          <span className="chip sm">{counts.done} {t('done', 'منتهي')}</span>
        </div>
      </div>

      <div className="tabs">
        <button className={'tab' + (tab === 'requests' ? ' on' : '')} onClick={() => navigate('/admin')}>
          {t('Requests', 'الطلبات')}
        </button>
        <button className={'tab' + (tab === 'users' ? ' on' : '')} onClick={() => navigate('/admin/users')}>
          {t('Users', 'المستخدمين')}
        </button>
      </div>

      {msg && <div className="alert err">{msg}</div>}

      {tab === 'requests' ? (
        <>
          <div className="field" style={{ marginBottom: 10 }}>
            <label className="lab" htmlFor="req-search">
              {t('Search requests', 'ابحث في الطلبات')}
            </label>
            <input
              id="req-search"
              className="inp"
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              dir="auto"
              placeholder={t(
                'Request code, customer, technician, problem or address',
                'كود الطلب، العميل، الفني، المشكلة أو العنوان'
              )}
            />
          </div>

          <div className="chips" style={{ marginBottom: 12 }}>
            {FILTERS.map((f) => (
              <button key={f} className={'chip' + (filter === f ? ' on' : '')} onClick={() => setFilter(f)}>
                {f === 'all' ? t('All', 'الكل') : statusLabel(f as S.Status)}
              </button>
            ))}
          </div>

          {reqs.length === 0 ? (
            term ? (
              <Empty
                title={t('Nothing matches this search', 'مفيش نتايج للبحث ده')}
                text={t('Try another code, name, phone or word from the problem.', 'جرب كود تاني، اسم، رقم، أو كلمة من المشكلة.')}
              />
            ) : (
              <Empty title={t('No requests here', 'مفيش طلبات هنا')} text={t('Nothing matches this filter yet.', 'مفيش حاجة مطابقة للفلتر ده.')} />
            )
          ) : (
            <div className="tbl">
              <div className="tr head">
                <span>{t('Code', 'الكود')}</span>
                <span>{t('Customer', 'العميل')}</span>
                <span>{t('Service', 'الخدمة')}</span>
                <span>{t('Status', 'الحالة')}</span>
                <span />
              </div>
              {reqs.map((r) => {
                const c = S.userById(r.customerId);
                const tech = S.userById(r.technicianId);
                return (
                  <div className="tr" key={r.id}>
                    <span className="code">{r.code}</span>
                    <span className="who">
                      <b>{c ? c.name : '-'}</b>
                    </span>
                    <span className="col2">
                      {catLabel(r.category)}
                      <span className="muted" style={{ display: 'block' }}>
                        {tech ? t('Tech: ', 'الفني: ') + tech.name : t('Unassigned', 'غير معين')}
                      </span>
                    </span>
                    <span>
                      <StatusPill s={r.status} />
                    </span>
                    <span className="acts">
                      <button className="linkbtn" onClick={() => navigate('/admin/r/' + r.id)}>
                        {t('Open', 'فتح')}
                      </button>
                      <button className="linkbtn" onClick={() => downloadRequestPdf(r)}>
                        {t('PDF', 'PDF')}
                      </button>
                      {(r.status === 'open' || r.status === 'quoted' || r.status === 'approved' || r.status === 'in_progress') && (
                        <button
                          className="linkbtn danger"
                          onClick={async () => {
                            const res = await S.cancelRequest(r.id);
                            if (!res.ok) setMsg(t('Could not cancel this request.', 'مش قادر ألغي الطلب ده.'));
                          }}
                        >
                          {t('Cancel', 'إلغاء')}
                        </button>
                      )}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : (
        <>
          {aDone && (
            <div className="alert ok addedbox">
              <b>{t('The admin was added.', 'الأدمن اتضاف.')}</b>{' '}
              {t('Signs in with', 'يدخل بـ')} <b dir="ltr">{aDone.phone}</b> / <b dir="ltr">{aDone.pass}</b>
            </div>
          )}
          {!addOpen ? (
            <div className="addrow">
              <button
                className="btn"
                onClick={() => {
                  setAddOpen(true);
                  setAErr('');
                  setADone(null);
                }}
              >
                {t('Add admin', 'إضافة أدمن')}
              </button>
            </div>
          ) : (
            <div className="addbox">
              <p className="addtitle">{t('New admin account', 'حساب أدمن جديد')}</p>
              <div className="field">
                <label className="lab" htmlFor="aname">
                  {t('Full name', 'الاسم بالكامل')}
                </label>
                <input
                  id="aname"
                  className="inp"
                  value={aName}
                  onChange={(e) => setAName(e.target.value)}
                  placeholder={t('Admin name', 'اسم الأدمن')}
                />
              </div>
              <div className="field">
                <label className="lab" htmlFor="aphone">
                  {t('Mobile number', 'رقم الموبايل')}
                </label>
                <input
                  id="aphone"
                  className="inp"
                  dir="ltr"
                  inputMode="tel"
                  value={aPhone}
                  onChange={(e) => setAPhone(e.target.value)}
                  placeholder="01X XXXX XXXX"
                />
              </div>
              <div className="field">
                <label className="lab" htmlFor="apass">
                  {t('Password', 'كلمة السر')}
                </label>
                <input
                  id="apass"
                  className="inp"
                  type="password"
                  dir="ltr"
                  value={aPass}
                  onChange={(e) => setAPass(e.target.value)}
                  placeholder={t('At least 6 characters', '6 حروف على الأقل')}
                />
              </div>
              {aErr && <div className="alert err">{aErr}</div>}
              <div className="btnrow">
                <button className="btn" disabled={aBusy} onClick={submitAdmin}>
                  {aBusy ? t('Adding...', 'بضيف...') : t('Add admin', 'إضافة أدمن')}
                </button>
                <button
                  className="btn ghost"
                  disabled={aBusy}
                  onClick={() => {
                    setAddOpen(false);
                    setAErr('');
                  }}
                >
                  {t('Cancel', 'إلغاء')}
                </button>
              </div>
            </div>
          )}
          <div className="tbl">
          <div className="tr head">
            <span>{t('Role', 'الدور')}</span>
            <span>{t('Name', 'الاسم')}</span>
            <span>{t('Phone', 'الموبايل')}</span>
            <span>{t('State', 'الحالة')}</span>
            <span />
          </div>
          {db.users.map((u) =>
            <Fragment key={u.id}>
            {delId === u.id && (
              <div
                className="tr delrow"
                role="dialog"
                aria-modal="true"
                onClick={(e) => {
                  if (e.target === e.currentTarget && !delBusy) {
                    setDelId('');
                    setDelMsg('');
                  }
                }}
              >
                <div className="confirmbox">
                  <p className="confirmq">{t('Delete this account permanently?', 'حذف الحساب ده نهائي؟')}</p>
                  <p className="muted who-del">
                    <b>{u.name}</b> · {u.phone}
                  </p>
                  <p className="muted">
                    {u.role === 'technician'
                      ? t(
                          'His requests and every request he is assigned to are deleted with their messages and photos, and this number cannot sign in again.',
                          'طلباته وكل طلب متعيّن عليه بيتمسحوا برسائلهم وصورهم، والرقم ده مش هيعرف يدخل تاني.'
                        )
                      : t(
                          'His requests, messages and photos stop being available, and this number cannot sign in again.',
                          'طلباته ورسائله وصوره مش هتكون متاحة، والرقم ده مش هيعرف يدخل تاني.'
                        )}
                  </p>
                  {delMsg && <div className="alert err">{delMsg}</div>}
                  <div className="btnrow">
                    <button className="btn danger" disabled={delBusy} onClick={() => removeUser(u.id)}>
                      {delBusy ? t('Deleting...', 'بمسح...') : t('Yes, delete it', 'أيوة، احذف الحساب')}
                    </button>
                    <button
                      className="btn ghost"
                      disabled={delBusy}
                      onClick={() => {
                        setDelId('');
                        setDelMsg('');
                      }}
                    >
                      {t('Cancel', 'إلغاء')}
                    </button>
                  </div>
                </div>
              </div>
            )}
            <div className={'tr' + (delId === u.id ? ' marked' : '')}>
              <span className="chip sm">{roleLabel(u.role)}</span>
              <span className="who">
                <span className="avatar">{u.name.slice(0, 1)}</span>
                <b>{u.name}</b>
                {u.role === 'technician' && u.verified && <VerifiedBadge />}
              </span>
              <span className="col2">{u.phone}</span>
              <span>
                <span className={'pill ' + (u.active ? 'done' : 'cancelled')}>
                  {u.active ? t('Active', 'نشط') : t('Suspended', 'موقوف')}
                </span>
                {u.role === 'technician' && (
                  <span className={'pill ' + (u.verified ? 'approved' : 'quoted')} style={{ marginInlineStart: 6 }}>
                    {u.verified ? t('Verified', 'موثّق') : t('Pending', 'مستني')}
                  </span>
                )}
              </span>
              <span className="acts">
                <button
                  className={'morebtn' + (actId === u.id ? ' on' : '')}
                  aria-label={t('Actions', 'إجراءات')}
                  aria-expanded={actId === u.id}
                  onClick={() => setActId(actId === u.id ? '' : u.id)}
                >
                  <IconDots />
                </button>
              </span>
              {actId === u.id && (
                <div className="actsheet">
                  {u.role === 'technician' && (
                    <button
                      className="btn ghost sm"
                      onClick={() => {
                        setActId('');
                        navigate('/admin/user/' + u.id);
                      }}
                    >
                      {t('Documents', 'المستندات')}
                    </button>
                  )}
                  {u.role === 'technician' && (
                    <button
                      className="btn ghost sm"
                      onClick={() => {
                        setActId('');
                        S.setVerified(u.id, !u.verified);
                      }}
                    >
                      {u.verified ? t('Unverify', 'شيل التوثيق') : t('Approve', 'وافِق')}
                    </button>
                  )}
                  {u.role !== 'admin' && (
                    <button
                      className="btn ghost sm"
                      onClick={() => {
                        setActId('');
                        S.setUserActive(u.id, !u.active);
                      }}
                    >
                      {u.active ? t('Suspend', 'إيقاف') : t('Restore', 'تفعيل')}
                    </button>
                  )}
                  {u.role !== 'admin' && u.id !== user.id && (
                    <button
                      className="btn ghost sm dangerline"
                      onClick={() => {
                        setActId('');
                        setDelId(u.id);
                        setDelMsg('');
                      }}
                    >
                      {t('Delete', 'حذف')}
                    </button>
                  )}
                  <button className="btn ghost sm" onClick={() => setActId('')}>
                    {t('Close', 'إغلاق')}
                  </button>
                </div>
              )}
            </div>
            </Fragment>
          )}
          </div>
        </>
      )}

      <p className="muted" style={{ marginTop: 18 }}>
        {t('Signed in as ', 'مسجل كـ ')}
        {user.name} · {S.fmtDate(user.createdAt, lang)}
      </p>
      <SupportLink navigate={navigate} />
    </div>
  );
}

/* ---------- account ---------- */

export function TechProfilePage({
  id,
  user,
  navigate,
}: {
  id: string;
  user: S.User;
  navigate: (p: string) => void;
}) {
  useDB();
  useLang();
  const tech = S.userById(id);
  const [imgs, setImgs] = useState<P.Photo[]>([]);
  const workKey = S.workPhotos(id).join(',');
  useEffect(() => {
    let alive = true;
    const ids = workKey ? workKey.split(',') : [];
    if (ids.length) P.getPhotos(ids).then((l) => alive && setImgs(l));
    else setImgs([]);
    return () => {
      alive = false;
    };
  }, [id, workKey]);

  if (!tech || tech.role !== 'technician') {
    return (
      <div className="wrap">
        <p className="muted">{t('Technician not found.', 'الفني مش موجود.')}</p>
      </div>
    );
  }
  const rt = S.ratingOf(tech.id);
  const cats = S.techCats(tech.id);

  return (
    <div className="wrap">
      <button className="iconbtn" onClick={() => navigate(user.role === 'customer' ? '/customer/techs' : '/' + user.role)}>
        {t('Back', 'رجوع')}
      </button>
      <div className="pagehead" style={{ marginTop: 14 }}>
        <div className="grow">
          <h1 className="h1">
            {tech.name}
            {tech.verified && <VerifiedBadge />}
          </h1>
          <p className="muted">{tech.area || t('Area not set', 'المنطقة مش محددة')}</p>
        </div>
        <span className={'pill ' + (tech.verified ? 'done' : 'quoted')}>
          {tech.verified ? t('Verified', 'موثّق') : t('Not verified', 'غير موثّق')}
        </span>
      </div>

      <div className="card pad">
        <div className="btnrow" style={{ gap: 10, flexWrap: 'wrap' }}>
          <span className="ratingline">
            <span aria-hidden="true">★</span>
            {rt.count ? rt.avg.toFixed(1) : '-'}
            <span style={{ fontWeight: 500, opacity: 0.75 }}>
              ({rt.count} {t('ratings', 'تقييم')})
            </span>
          </span>
          <span className="chip sm">
            {S.completedJobs(tech.id)}{' '}
            {S.completedJobs(tech.id) === 1 ? t('job done', 'شغلانة خلصت') : t('jobs done', 'شغلانة خلصت')}
          </span>
        </div>
        {cats.length > 0 && (
          <div className="ratebox" style={{ marginTop: 12 }}>
            {cats.map((c) => (
              <span className="chip sm" key={c}>
                {catLabel(c)}
              </span>
            ))}
          </div>
        )}
        {user.role === 'customer' && (
          <div className="btnrow" style={{ marginTop: 14 }}>
            <button className="btn ghost" onClick={() => S.toggleFav(tech.id)}>
              {S.isFav(tech.id) ? t('Remove from favourites', 'شيله من المفضلة') : t('Add to favourites', 'ضيفه للمفضلة')}
            </button>
          </div>
        )}
      </div>

      <div className="card pad" style={{ marginTop: 14 }}>
        <h2 className="h2" style={{ marginTop: 0 }}>
          {t('Work photos', 'صور من الشغل')}
        </h2>
        {imgs.length === 0 ? (
          <p className="muted">{t('No work photos yet.', 'لسه مفيش صور شغل.')}</p>
        ) : (
          <div className="thumbs">
            {imgs.map((p) => (
              <div className="thumb" key={p.id}>
                <img src={p.dataUrl} alt="" />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function TechSearch({ user, navigate }: { user: S.User; navigate: (p: string) => void }) {
  useDB();
  useLang();
  const [cat, setCat] = useState('');
  const [minRate, setMinRate] = useState(0);
  const [maxKm, setMaxKm] = useState(0);
  const myGeo = user.geo || (S.getDB().requests.find((r) => r.customerId === user.id && r.geo) || {}).geo;

  const rows = S.technicians()
    .filter((tc) => tc.verified)
    .map((tc) => ({ tc, rt: S.ratingOf(tc.id), km: S.distanceKm(myGeo, tc.geo) }))
    .filter((x) => (cat ? S.techCats(x.tc.id).indexOf(cat) >= 0 : true))
    .filter((x) => (minRate ? x.rt.count > 0 && x.rt.avg >= minRate : true))
    .filter((x) => (maxKm ? x.km !== null && x.km <= maxKm : true))
    .sort((a, b) => {
      if (a.km === null && b.km !== null) return 1;
      if (b.km === null && a.km !== null) return -1;
      if (a.km !== null && b.km !== null && a.km !== b.km) return a.km - b.km;
      return b.rt.avg - a.rt.avg;
    });

  return (
    <div className="wrap">
      <button className="iconbtn" onClick={() => navigate('/customer')}>
        {t('Back', 'رجوع')}
      </button>
      <div className="pagehead" style={{ marginTop: 14 }}>
        <div className="grow">
          <h1 className="h1">{t('Technicians', 'الفنيين')}</h1>
          <p className="muted">{t('Filter by work, rating or distance.', 'فلتر بالمجال أو التقييم أو المسافة.')}</p>
        </div>
      </div>

      <div className="card pad">
        <div className="field">
          <label className="lab">{t('Work', 'المجال')}</label>
          <div className="ratebox">
            <button type="button" className={'pickchip' + (cat === '' ? ' on' : '')} onClick={() => setCat('')}>
              {t('All', 'الكل')}
            </button>
            {CATEGORIES.filter((c) => c.key !== 'other').map((c) => (
              <button
                type="button"
                key={c.key}
                className={'pickchip' + (cat === c.key ? ' on' : '')}
                onClick={() => setCat(cat === c.key ? '' : c.key)}
              >
                {catLabel(c.key)}
              </button>
            ))}
          </div>
        </div>
        <div className="field">
          <label className="lab">{t('Rating', 'التقييم')}</label>
          <div className="ratebox">
            {[0, 3, 4, 4.5].map((v) => (
              <button
                type="button"
                key={v}
                className={'pickchip' + (minRate === v ? ' on' : '')}
                onClick={() => setMinRate(v)}
              >
                {v === 0 ? t('Any', 'أي تقييم') : '★ ' + v + '+'}
              </button>
            ))}
          </div>
        </div>
        <div className="field">
          <label className="lab">{t('Distance', 'المسافة')}</label>
          <div className="ratebox">
            {[0, 5, 10, 25].map((v) => (
              <button
                type="button"
                key={v}
                className={'pickchip' + (maxKm === v ? ' on' : '')}
                onClick={() => setMaxKm(v)}
              >
                {v === 0 ? t('Any distance', 'أي مسافة') : t('Within ', 'في حدود ') + v + ' km'}
              </button>
            ))}
          </div>
          {!myGeo && (
            <p className="muted" style={{ marginTop: 8 }}>
              {t(
                'Set your location on a request or in your account to filter by distance.',
                'حدد موقعك في طلب أو في حسابك عشان تفلتر بالمسافة.'
              )}
            </p>
          )}
        </div>
      </div>

      <div className="section">
        <h2 className="h2">
          {rows.length} {rows.length === 1 ? t('technician', 'فني') : t('technicians', 'فنيين')}
        </h2>
        {rows.length === 0 ? (
          <Empty title={t('No match', 'مفيش نتايج')} text={t('Loosen a filter and try again.', 'خفف الفلتر وجرب تاني.')} />
        ) : (
          <div className="list">
            {rows.map(({ tc, rt, km }) => (
              <button key={tc.id} className="req" onClick={() => navigate('/tech/' + tc.id)}>
                <div className="top">
                  <span className="cat">{tc.name}</span>
                  {tc.verified && <VerifiedBadge />}
                  <RatingLine userId={tc.id} />
                </div>
                <div className="meta">
                  <span dir="auto">{tc.area || t('Area not set', 'المنطقة مش محددة')}</span>
                  <span>
                    {km === null ? t('Distance unknown', 'المسافة غير معروفة') : km + ' km'}
                  </span>
                  <span>
                    {S.completedJobs(tc.id)} {t('jobs done', 'شغلانة')}
                  </span>
                </div>
                <div className="foot">
                  <span className="code">{S.techCats(tc.id).map((c) => catLabel(c)).join(' · ') || t('No categories set', 'مفيش مجالات')}</span>
                  <span className="spacer" />
                  <span>{rt.count ? '★ ' + rt.avg.toFixed(1) : t('No ratings yet', 'لسه مفيش تقييم')}</span>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

const NOTIF_LABEL: Record<string, { en: string; ar: string }> = {
  quote_waiting: { en: 'A technician sent you a price to approve', ar: 'فني بعتلك سعر مستني موافقتك' },
  rate_tech: { en: 'Rate the technician on a finished job', ar: 'قيّم الفني على شغل خلص' },
  new_message: { en: 'New message on your request', ar: 'رسالة جديدة على طلبك' },
  approved_start: { en: 'The customer approved your price, you can start', ar: 'العميل وافق على سعرك، تقدر تبدأ' },
  rate_customer: { en: 'Rate the customer on a finished job', ar: 'قيّم العميل على شغل خلص' },
  new_signup: { en: 'A new account signed up, review it', ar: 'حساب جديد سجّل، محتاج مراجعتك' },
  documents_pending: { en: 'A technician sent his documents, waiting for approval', ar: 'فني بعت مستنداته مستني موافقتك' },
};

export function NotificationsPage({ user, navigate }: { user: S.User; navigate: (p: string) => void }) {
  useDB();
  const lang = useLang();
  const list = S.notifications(user.id);
  return (
    <div className="wrap">
      <button className="iconbtn" onClick={() => navigate('/' + user.role)}>
        {t('Back', 'رجوع')}
      </button>
      <div className="pagehead" style={{ marginTop: 14 }}>
        <div className="grow">
          <h1 className="h1">{t('Notifications', 'التنبيهات')}</h1>
          <p className="muted">{t('What is waiting on you right now.', 'اللي مستني منك دلوقتي.')}</p>
        </div>
      </div>
      {list.length === 0 ? (
        <Empty title={t('Nothing waiting', 'مفيش حاجة مستنياك')} text={t('New activity on your requests shows up here.', 'أي جديد على طلباتك بيظهر هنا.')} />
      ) : (
        <div className="list">
          {list.map((n, i) => {
            const r = n.requestId ? S.requestById(n.requestId) : null;
            const who = n.actorId ? S.userById(n.actorId) : null;
            const lab = NOTIF_LABEL[n.kind];
            const target = n.actorId ? '/admin/user/' + n.actorId : '/' + user.role + '/r/' + n.requestId;
            return (
              <button key={i} className="req" onClick={() => navigate(target)}>
                <div className="top">
                  <span className="cat">{lab ? (getLang() === 'ar' ? lab.ar : lab.en) : n.kind}</span>
                  {r && <StatusPill s={r.status} />}
                  {who && <span className="pill quoted">{roleLabel(who.role)}</span>}
                </div>
                <div className="foot">
                  <span className="code">{r ? r.code : who ? who.name : ''}</span>
                  <span className="spacer" />
                  <span>{S.fmtDate(n.at, lang)}</span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function AdminUserPage({ id, navigate }: { id: string; navigate: (p: string) => void }) {
  useDB();
  const lang = useLang();
  const u = S.userById(id);
  const [docs, setDocs] = useState<P.Photo[]>([]);
  const [zoom, setZoom] = useState<P.Photo | null>(null);
  const docKey = u && u.docs ? (u.docs.idCard || '') + ',' + (u.docs.criminal || '') : '';
  useEffect(() => {
    let alive = true;
    const ids = docKey ? docKey.split(',').filter(Boolean) : [];
    if (ids.length) P.getPhotos(ids).then((l) => alive && setDocs(l));
    else setDocs([]);
    return () => {
      alive = false;
    };
  }, [id, docKey]);

  if (!u) {
    return (
      <div className="wrap">
        <p className="muted">{t('User not found.', 'المستخدم مش موجود.')}</p>
      </div>
    );
  }

  return (
    <div className="wrap">
      <button className="iconbtn" onClick={() => navigate('/admin/users')}>
        {t('Back', 'رجوع')}
      </button>
      <div className="pagehead" style={{ marginTop: 14 }}>
        <div className="grow">
          <h1 className="h1">{u.name}</h1>
          <p className="muted">
            {roleLabel(u.role)} · {u.phone}
            {u.area ? ' · ' + u.area : ''}
          </p>
        </div>
        {u.role === 'technician' && (
          <span className={'pill ' + (u.verified ? 'done' : 'quoted')}>
            {u.verified ? t('Verified', 'موثّق') : t('Pending', 'مستني')}
          </span>
        )}
      </div>

      {u.role === 'technician' && (
        <div className="card pad">
          <h2 className="h2" style={{ marginTop: 0 }}>
            {t('Signup documents', 'مستندات التسجيل')}
          </h2>
          <p className="muted">
            {t('Check both before approving the account.', 'راجع الاتنين قبل ما توافق على الحساب.')}
          </p>
          {docs.length === 0 ? (
            <p className="muted">{t('No documents uploaded.', 'مفيش مستندات مرفوعة.')}</p>
          ) : (
            <div className="thumbs">
              {docs.map((p) => (
                <button type="button" className="thumb" key={p.id} onClick={() => setZoom(p)}>
                  <img src={p.dataUrl} alt="" />
                </button>
              ))}
            </div>
          )}
          <div className="btnrow" style={{ marginTop: 14 }}>
            <button className="btn" onClick={() => S.setVerified(u.id, !u.verified)}>
              {u.verified ? t('Remove verification', 'شيل التوثيق') : t('Approve technician', 'وافق على الفني')}
            </button>
            <button className="btn ghost" onClick={() => S.setUserActive(u.id, !u.active)}>
              {u.active ? t('Suspend account', 'إيقاف الحساب') : t('Restore account', 'تفعيل الحساب')}
            </button>
          </div>
        </div>
      )}

      {zoom && (
        <div className="lightbox" onClick={() => setZoom(null)}>
          <img src={zoom.dataUrl} alt="" />
          <button type="button" className="iconbtn lightclose" onClick={() => setZoom(null)}>
            {t('Close', 'قفل')}
          </button>
        </div>
      )}

      <p className="muted" style={{ marginTop: 18 }}>
        {t('Joined ', 'انضم ') + S.fmtDate(u.createdAt, lang)}
      </p>
    </div>
  );
}

export function SettingsPage({ user, navigate }: { user: S.User; navigate: (p: string) => void }) {
  useDB();
  const lang = useLang();
  const [delAsk, setDelAsk] = useState(false);
  const [delBusy, setDelBusy] = useState(false);
  const [delErr, setDelErr] = useState('');

  async function doDelete() {
    setDelBusy(true);
    setDelErr('');
    const res = await S.deleteAccount();
    setDelBusy(false);
    if (!res.ok) {
      const msg = res.error && res.error !== 'delete' && res.error !== 'write' ? res.error : '';
      setDelErr(msg || t('The account was not deleted. Try again.', 'الحساب متمسحش. جرّب تاني.'));
      return;
    }
    navigate('/');
  }

  return (
    <div className="wrap">
      <button className="iconbtn" onClick={() => navigate('/account')}>
        {t('Back', 'رجوع')}
      </button>
      <div className="pagehead" style={{ marginTop: 14 }}>
        <div className="grow">
          <h1 className="h1">{t('Settings', 'الإعدادات')}</h1>
          <p className="muted">{t('Privacy and your account.', 'الخصوصية وحسابك.')}</p>
        </div>
      </div>

      <div className="card pad">
        <h2 className="h2" style={{ marginTop: 0 }}>
          {t('Privacy', 'الخصوصية')}
        </h2>
        <ul className="plainlist">
          <li>
            {t(
              'Your name, mobile number and area are shown only to the people on a request with you, and to the admin.',
              'اسمك ورقم موبايلك ومنطقتك بيظهروا بس للناس اللي معاك على طلب، وللإدارة.'
            )}
          </li>
          <li>
            {t(
              'Photos on a request are visible to the customer, the technician and the admin on that request.',
              'صور الطلب بتظهر للعميل والفني والإدارة على نفس الطلب.'
            )}
          </li>
          <li>
            {t(
              'Your documents (national ID and criminal record) are visible to the admin only.',
              'مستنداتك (البطاقة والفيش) بتظهر للإدارة بس.'
            )}
          </li>
          <li>
            {t('Your number is not published, and we do not sell data.', 'رقمك مش منشور، وإحنا مش بنبيع بيانات.')}
          </li>
        </ul>
      </div>

      <div className="card pad" style={{ marginTop: 14 }}>
        <h2 className="h2" style={{ marginTop: 0 }}>
          {t('Account', 'الحساب')}
        </h2>
        <button className="rowbtn" onClick={() => navigate('/account')}>
          <b>{t('Edit account', 'تعديل الحساب')}</b>
          <span>{t('Name, number, area and photos', 'الاسم والرقم والمنطقة والصور')}</span>
        </button>
      </div>

      <div className="card pad" style={{ marginTop: 14 }}>
        <h2 className="h2" style={{ marginTop: 0 }}>
          {t('Help', 'المساعدة')}
        </h2>
        <button className="rowbtn" onClick={() => navigate('/support')}>
          <b>{t('Complaints and help', 'الشكاوي والمساعدة')}</b>
          <span>{t('Complaints line and email', 'خط الشكاوي والإيميل')}</span>
        </button>
      </div>

      <div style={{ marginTop: 26 }}>
        <button
          className="btn ghost block logoutbtn"
          onClick={() => {
            S.signOut();
            navigate('/');
          }}
        >
          {t('Log out', 'تسجيل خروج')}
        </button>
        {user.role === 'admin' ? null : !delAsk ? (
          <button className="btn ghost block logoutbtn" style={{ marginTop: 10 }} onClick={() => setDelAsk(true)}>
            {t('Delete account', 'حذف حساب')}
          </button>
        ) : (
          <div className="confirmbox">
            <p className="confirmq">{t('Delete the account permanently?', 'حذف الحساب نهائي؟')}</p>
            <p className="muted">
              {user.role === 'technician'
                ? t(
                    'Deleting your account also deletes every request you are assigned to, with its messages and photos. This number cannot sign in again.',
                    'حذف حسابك بيمسح كمان كل طلب انت متعيّن عليه، برسائله وصوره. والرقم ده مش هيعرف يدخل تاني.'
                  )
                : t(
                    'Your requests, messages and photos stop being available, and this number cannot sign in again.',
                    'طلباتك ورسائلك وصورك مش هتكون متاحة، والرقم ده مش هيعرف يدخل تاني.'
                  )}
            </p>
            {delErr && <div className="alert err">{delErr}</div>}
            <div className="btnrow">
              <button className="btn danger" disabled={delBusy} onClick={doDelete}>
                {delBusy ? t('Deleting...', 'بمسح...') : t('Yes, delete it', 'أيوة، احذف الحساب')}
              </button>
              <button className="btn ghost" disabled={delBusy} onClick={() => setDelAsk(false)}>
                {t('Cancel', 'إلغاء')}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function SupportPage({ user, navigate }: { user: S.User; navigate: (p: string) => void }) {
  useDB();
  useLang();
  const [name, setName] = useState(user.name);
  const [code, setCode] = useState('');
  const [text, setText] = useState('');

  const mailto = (subject: string, body: string) =>
    'mailto:' +
    SUPPORT_EMAIL +
    '?subject=' +
    encodeURIComponent(subject) +
    '&body=' +
    encodeURIComponent(body);

  const complaintMail = () => {
    const subject = (code.trim() ? '[' + code.trim() + '] ' : '') + t('Complaint', 'شكوى') + ' - ' + name.trim();
    const body =
      t('Name: ', 'الاسم: ') +
      name.trim() +
      '\n' +
      (code.trim() ? t('Request number: ', 'رقم الطلب: ') + code.trim() + '\n' : '') +
      '\n' +
      text.trim();
    return mailto(subject, body);
  };

  return (
    <div className="wrap">
      <button className="iconbtn" onClick={() => navigate('/' + user.role)}>
        {t('Back', 'رجوع')}
      </button>

      <div className="pagehead" style={{ marginTop: 14 }}>
        <div className="grow">
          <h1 className="h1">{t('Complaints and help', 'الشكاوي والمساعدة')}</h1>
          <p className="muted">
            {t(
              'Call or email the complaints team about any request or account.',
              'اتصل أو ابعت إيميل لفريق الشكاوي بخصوص أي طلب أو حساب.'
            )}
          </p>
        </div>
      </div>

      <div className="card pad">
        <h2 className="h2" style={{ marginTop: 0 }}>
          {t('Complaints line', 'خط الشكاوي')}
        </h2>
        <p className="muted">{t('Open every day, 9 AM to 9 PM.', 'مفتوح كل يوم من ٩ الصبح لـ ٩ بالليل.')}</p>
        <p className="supportnum">{SUPPORT_PHONE}</p>
        <div className="btnrow">
          <a className="btn" href={'tel:' + SUPPORT_PHONE}>
            {t('Call the complaints line', 'اتصل بخط الشكاوي')}
          </a>
        </div>
      </div>

      <div className="card pad" style={{ marginTop: 14 }}>
        <h2 className="h2" style={{ marginTop: 0 }}>
          {t('Complaints email', 'إيميل الشكاوي')}
        </h2>
        <p className="muted">
          {t('Write to us and attach photos if you have any.', 'اكتبلنا وحط صور لو عندك.')}
        </p>
        <p className="supportnum" dir="ltr">
          {SUPPORT_EMAIL}
        </p>
        <div className="btnrow">
          <a className="btn ghost" href={mailto(t('Complaint', 'شكوى'), '')}>
            {t('Send an email', 'ابعت إيميل')}
          </a>
        </div>
      </div>

      <div className="card pad" style={{ marginTop: 14 }}>
        <h2 className="h2" style={{ marginTop: 0 }}>
          {t('Write your complaint here', 'اكتب شكوتك هنا')}
        </h2>
        <p className="muted">
          {t(
            'Fill this in and we open it in your email app, ready to send to the complaints inbox.',
            'املا البيانات وهنفتحها في تطبيق الإيميل عندك جاهزة تتبعت للشكاوي.'
          )}
        </p>
        <div className="field">
          <label className="lab" htmlFor="sup-name">
            {t('Your name', 'اسمك')}
          </label>
          <input id="sup-name" className="inp" value={name} onChange={(e) => setName(e.target.value)} dir="auto" />
        </div>
        <div className="field">
          <label className="lab" htmlFor="sup-code">
            {t('Request number (optional)', 'رقم الطلب (اختياري)')}
          </label>
          <input id="sup-code" className="inp" value={code} onChange={(e) => setCode(e.target.value)} dir="ltr" />
        </div>
        <div className="field">
          <label className="lab" htmlFor="sup-text">
            {t('What happened?', 'إيه اللي حصل؟')}
          </label>
          <textarea
            id="sup-text"
            className="inp"
            value={text}
            onChange={(e) => setText(e.target.value)}
            dir="auto"
            rows={5}
          />
        </div>
        <div className="btnrow" style={{ marginTop: 14 }}>
          {text.trim() ? (
            <a className="btn" href={complaintMail()}>
              {t('Open my email app', 'افتح تطبيق الإيميل')}
            </a>
          ) : (
            <button className="btn" type="button" disabled>
              {t('Open my email app', 'افتح تطبيق الإيميل')}
            </button>
          )}
        </div>
        <p className="muted" style={{ marginTop: 10 }}>
          {t('Nothing is sent from this page by itself.', 'مفيش حاجة بتتبعت من الصفحة دي لوحدها.')}
        </p>
      </div>
    </div>
  );
}

export function AccountPage({ user, navigate }: { user: S.User; navigate: (p: string) => void }) {
  useDB();
  const lang = useLang();

  const [name, setName] = useState(user.name);
  const [phone, setPhone] = useState(user.phone);
  const [area, setArea] = useState(user.area || '');
  const [cats, setCats] = useState<string[]>(S.techCats(user.id));
  const [docBusy, setDocBusy] = useState(false);
  const [docErr, setDocErr] = useState('');

  async function uploadDoc(which: 'idCard' | 'criminal', e: ChangeEvent<HTMLInputElement>) {
    const f = (e.target.files || [])[0];
    e.target.value = '';
    if (!f) return;
    setDocBusy(true);
    try {
      const c = await P.compressImage(f);
      const path = await P.uploadPhoto(c.dataUrl, 'documents/' + user.id, which === 'idCard' ? 'id_card' : 'criminal');
      const other = user.docs || {};
      const idPath = which === 'idCard' ? path : other.idCard || '';
      const crimPath = which === 'criminal' ? path : other.criminal || '';
      if (idPath && crimPath) await S.setUserDocs(user.id, idPath, crimPath);
    } catch (er) {
      setDocErr(t('The upload did not go through. Try again.', 'الرفع متمّش. جرّب تاني.'));
    }
    setDocBusy(false);
  }
  const [pmsg, setPmsg] = useState('');
  const [perr, setPerr] = useState('');

  const [cur, setCur] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [wmsg, setWmsg] = useState('');
  const [werr, setWerr] = useState('');
  const [editing, setEditing] = useState(false);
  const [pwOpen, setPwOpen] = useState(false);

  const areaLabel = user.role === 'technician' ? t('Service area', 'منطقة الخدمة') : t('Address', 'العنوان');

  const ACCOUNT_ERR: Record<string, { en: string; ar: string }> = {
    name: { en: 'Enter your name.', ar: 'اكتب اسمك.' },
    phone: { en: 'Enter a valid Egyptian mobile number.', ar: 'اكتب رقم موبايل مصري صحيح.' },
    exists: { en: 'This number already has an account.', ar: 'الرقم ده عنده حساب بالفعل.' },
    wrongpass: { en: 'Current password is wrong.', ar: 'كلمة السر الحالية غلط.' },
    password: { en: 'New password needs at least 6 characters.', ar: 'كلمة السر الجديدة لازم 6 حروف على الأقل.' },
    samepass: { en: 'Pick a password different from the current one.', ar: 'اختار كلمة سر مختلفة عن الحالية.' },
    match: { en: 'The two passwords do not match.', ar: 'كلمتين السر مش زي بعض.' },
  };
  const msgFor = (key: string) => {
    const x = ACCOUNT_ERR[key];
    if (!x) return '';
    return getLang() === 'ar' ? x.ar : x.en;
  };

  async function saveProfile(e: FormEvent) {
    e.preventDefault();
    setPmsg('');
    setPerr('');
    const res = await S.updateProfile({ name, phone, area, cats });
    if (!res.ok) {
      setPerr(res.error || 'name');
      return;
    }
    setName(name.trim());
    setPhone(S.normalizePhone(phone));
    setArea(area.trim());
    setEditing(false);
    setPmsg(t('Saved.', 'تم الحفظ.'));
  }

  async function savePassword(e: FormEvent) {
    e.preventDefault();
    setWmsg('');
    setWerr('');
    if (next !== again) {
      setWerr('match');
      return;
    }
    const res = await S.changePassword(cur, next);
    if (!res.ok) {
      setWerr(res.error || 'password');
      return;
    }
    setCur('');
    setNext('');
    setAgain('');
    setPwOpen(false);
    setWmsg(t('Password changed.', 'تم تغيير كلمة السر.'));
  }

  return (
    <div className="wrap">
      <button className="iconbtn" onClick={() => navigate('/' + user.role)}>
        {t('Back', 'رجوع')}
      </button>

      <div className="pagehead" style={{ marginTop: 14 }}>
        <div className="grow">
          <h1 className="h1">{t('My account', 'حسابي')}</h1>
          <p className="muted">{t('Your name, number and password.', 'اسمك ورقمك وكلمة السر.')}</p>
        </div>
        <span className="chip sm">{roleLabel(user.role)}</span>
        {(() => {
          const rr = S.ratingOf(user.id);
          return rr.count ? (
            <span className="ratingline">
              <span aria-hidden="true">★</span>
              {rr.avg.toFixed(1)}
              <span style={{ fontWeight: 500, opacity: 0.75 }}>
                ({rr.count} {t('ratings', 'تقييم')})
              </span>
            </span>
          ) : (
            <span className="chip sm">{t('No ratings yet', 'لسه مفيش تقييم')}</span>
          );
        })()}
      </div>

            <div className="acctmenu">
        <button
          className="rowbtn"
          onClick={() => {
            const el = document.getElementById('edit-account');
            if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }}
        >
          <b>{t('Edit account', 'تعديل الحساب')}</b>
          <span>{t('Name, number, area and photos', 'الاسم والرقم والمنطقة والصور')}</span>
        </button>
        <button className="rowbtn" onClick={() => navigate('/settings')}>
          <b>{t('Settings', 'الإعدادات')}</b>
          <span>{t('Privacy and log out', 'الخصوصية وتسجيل الخروج')}</span>
        </button>
        <button className="rowbtn" onClick={() => navigate('/support')}>
          <b>{t('Complaints and help', 'الشكاوي والمساعدة')}</b>
          <span>{t('Call or email the complaints team', 'اتصل أو ابعت إيميل لفريق الشكاوي')}</span>
        </button>
      </div>
      <div id="edit-account" />
<div className="card pad">
        <div className="sechead">
          <h2 className="h2" style={{ marginTop: 0 }}>
            {t('Profile', 'البيانات')}
          </h2>
          <button
            type="button"
            className="editbtn"
            aria-label={editing ? t('Stop editing', 'إلغاء التعديل') : t('Edit profile', 'تعديل البيانات')}
            aria-pressed={editing}
            onClick={() => setEditing((v) => !v)}
          >
            {editing ? <IconXSmall /> : <IconPencilSmall />}
          </button>
        </div>
        {pmsg && <div className="alert ok">{pmsg}</div>}
        {perr && <div className="alert err">{msgFor(perr)}</div>}
        <form onSubmit={saveProfile} noValidate>
          {!editing && (
            <dl className="kv datarows">
              <div>
                <dt>{t('Full name', 'الاسم بالكامل')}</dt>
                <dd>{user.name}</dd>
              </div>
              <div>
                <dt>{t('Mobile number', 'رقم الموبايل')}</dt>
                <dd dir="ltr">{user.phone}</dd>
              </div>
              {user.role !== 'admin' && (
                <div>
                  <dt>{areaLabel}</dt>
                  <dd>{user.area || t('Not set', 'مش محدد')}</dd>
                </div>
              )}
            </dl>
          )}
          {editing && (
            <>
          <div className="field">
            <label className="lab" htmlFor="acc-name">
              {t('Full name', 'الاسم بالكامل')}
            </label>
            <input id="acc-name" className="inp" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="field">
            <label className="lab" htmlFor="acc-phone">
              {t('Mobile number', 'رقم الموبايل')}
            </label>
            <input
              id="acc-phone"
              className="inp"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              inputMode="tel"
              dir="ltr"
            />
          </div>
          {user.role !== 'admin' && (
            <div className="field">
              <label className="lab" htmlFor="acc-area">
                {areaLabel}
              </label>
              <input id="acc-area" className="inp" value={area} onChange={(e) => setArea(e.target.value)} dir="auto" />
            </div>
          )}
            </>
          )}
          {user.role === 'technician' && (
            <div className="field">
              <label className="lab">{t('Account state', 'حالة الحساب')}</label>
              <p>
                <span className={'pill ' + (user.verified ? 'done' : 'quoted')}>
                  {user.verified ? t('Verified by admin', 'موثّق من الإدارة') : t('Waiting for admin approval', 'مستني موافقة الإدارة')}
                </span>
              </p>
            </div>
          )}
          {user.role === 'technician' && (
            <div className="field">
              <label className="lab">{t('Work location', 'موقع الشغل')}</label>
              <p className="muted" style={{ marginBottom: 8 }}>
                {user.geo
                  ? t('Saved. Customers can see how far you are.', 'محفوظ. العملاء بيشوفوا بعدك عنهم.')
                  : t('Optional. Set it so nearby customers find you.', 'اختياري. حدده عشان العملاء القريبين يلاقوك.')}
              </p>
              <button
                type="button"
                className="btn ghost sm"
                onClick={() => {
                  if (!navigator.geolocation) return;
                  navigator.geolocation.getCurrentPosition(
                    (pos) => {
                      S.updateProfile({
                        name: user.name,
                        phone: user.phone,
                        area,
                        cats,
                        geo: { lat: pos.coords.latitude, lng: pos.coords.longitude },
                      });
                    },
                    () => {},
                    { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 }
                  );
                }}
              >
                {user.geo ? t('Update my location', 'حدّث موقعي') : t('Use my location', 'استخدم موقعي')}
              </button>
            </div>
          )}
          {user.role === 'technician' && (
            <div className="field">
              <label className="lab">{t('Your documents', 'مستنداتك')}</label>
              <p className="muted" style={{ marginBottom: 8 }}>
                {user.docs && user.docs.idCard && user.docs.criminal
                  ? t('National ID and criminal record uploaded.', 'البطاقة والفيش مرفوعين.')
                  : t(
                      'Upload your national ID photo and your criminal record certificate so the admin can approve you.',
                      'ارفع صورة البطاقة والفيش عشان الإدارة توافق عليك.'
                    )}
              </p>
              <div className="btnrow" style={{ gap: 10, flexWrap: 'wrap' }}>
                <label className={'btn ghost sm filebtn' + (docBusy ? ' busy' : '')}>
                  {user.docs && user.docs.idCard ? t('Replace ID photo', 'غيّر صورة البطاقة') : t('Upload ID photo', 'ارفع صورة البطاقة')}
                  <input type="file" accept="image/*" onChange={(e) => uploadDoc('idCard', e)} disabled={docBusy} />
                </label>
                <label className={'btn ghost sm filebtn' + (docBusy ? ' busy' : '')}>
                  {user.docs && user.docs.criminal ? t('Replace certificate', 'غيّر الفيش') : t('Upload certificate', 'ارفع الفيش')}
                  <input type="file" accept="image/*" onChange={(e) => uploadDoc('criminal', e)} disabled={docBusy} />
                </label>
                {docErr && <p className="muted" style={{ color: '#B42318' }}>{docErr}</p>}
              </div>
            </div>
          )}
          {user.role === 'technician' && (
            <div className="field">
              <label className="lab">{t('Work categories', 'مجالات الشغل')}</label>
              <p className="muted" style={{ marginBottom: 8 }}>
                {t('Pick the work you do. Requests outside these do not reach you.', 'اختار شغلك. الطلبات اللي برا المجالات دي مش هتوصلك.')}
              </p>
              <div className="ratebox">
                {CATEGORIES.filter((c) => c.key !== 'other').map((c) => {
                  const on = cats.indexOf(c.key) >= 0;
                  return (
                    <button
                      key={c.key}
                      type="button"
                      className={'pickchip' + (on ? ' on' : '')}
                      disabled={!editing}
                      onClick={() => setCats(on ? cats.filter((x) => x !== c.key) : [...cats, c.key])}
                    >
                      {catLabel(c.key)}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          {editing && (
            <div className="btnrow" style={{ marginTop: 16 }}>
              <button className="btn" type="submit">
                {t('Save changes', 'حفظ التعديلات')}
              </button>
            </div>
          )}
        </form>
      </div>

      <div className="card pad" style={{ marginTop: 14 }}>
        <h2 className="h2" style={{ marginTop: 0 }}>
          {t('Password', 'كلمة السر')}
        </h2>
        {wmsg && <div className="alert ok">{wmsg}</div>}
        {werr && <div className="alert err">{msgFor(werr)}</div>}
        {!pwOpen ? (
          <button type="button" className="btn ghost block dangerline" onClick={() => setPwOpen(true)}>
            {t('Change password', 'تغيير كلمة السر')}
          </button>
        ) : (
          <form onSubmit={savePassword} noValidate>
            <div className="field">
              <label className="lab" htmlFor="acc-cur">
                {t('Current password', 'كلمة السر الحالية')}
              </label>
              <input id="acc-cur" className="inp" type="password" value={cur} onChange={(e) => setCur(e.target.value)} />
            </div>
            <div className="field">
              <label className="lab" htmlFor="acc-new">
                {t('New password', 'كلمة السر الجديدة')}
              </label>
              <input
                id="acc-new"
                className="inp"
                type="password"
                value={next}
                onChange={(e) => setNext(e.target.value)}
                placeholder={t('At least 6 characters', '6 حروف على الأقل')}
              />
            </div>
            <div className="field">
              <label className="lab" htmlFor="acc-again">
                {t('New password again', 'كلمة السر الجديدة تاني')}
              </label>
              <input id="acc-again" className="inp" type="password" value={again} onChange={(e) => setAgain(e.target.value)} />
            </div>
            <div className="btnrow" style={{ marginTop: 16 }}>
              <button className="btn" type="submit">
                {t('Change password', 'تغيير كلمة السر')}
              </button>
              <button
                className="btn ghost"
                type="button"
                onClick={() => {
                  setPwOpen(false);
                  setCur('');
                  setNext('');
                  setAgain('');
                  setWerr('');
                }}
              >
                {t('Cancel', 'إلغاء')}
              </button>
            </div>
          </form>
        )}
      </div>

      <p className="muted" style={{ marginTop: 18 }}>
        {t('Signed in as ', 'مسجل كـ ')}
        {user.name} · {S.fmtDate(user.createdAt, lang)}
      </p>
    </div>
  );
              }
