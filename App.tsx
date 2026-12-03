import { useEffect, useState, FormEvent, ChangeEvent } from 'react';
import * as S from './store';
import * as P from './photos';
import { t, getLang, setLang, initLang } from './i18n';
import { BRAND_MARK, BRAND_WORD } from './brand';
import {
  useDB,
  useLang,
  CustomerPage,
  TechnicianPage,
  AdminPage,
  AccountPage,
  SettingsPage,
  TechProfilePage,
  NotificationsPage,
} from './views';

const BASE = ((import.meta as any).env?.BASE_URL || '/').replace(/\/$/, '');

export function navigate(to: string) {
  const url = BASE + to;
  if (url !== location.pathname + location.search) history.pushState({}, '', url);
  window.dispatchEvent(new PopStateEvent('popstate'));
  window.scrollTo(0, 0);
}

function usePath() {
  const [p, setP] = useState(location.pathname);
  useEffect(() => {
    const on = () => setP(location.pathname);
    window.addEventListener('popstate', on);
    return () => window.removeEventListener('popstate', on);
  }, []);
  return p;
}

function routeOf(p: string) {
  let path = p;
  if (BASE && path.startsWith(BASE)) path = path.slice(BASE.length);
  if (!path.startsWith('/')) path = '/' + path;
  return path;
}

const BRAND_SRC = BRAND_MARK;

/* ---------- language button ---------- */
/* ---------- icons (inline, no dependency) ---------- */

function IconBell() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.7 21a2 2 0 0 1-3.4 0" />
    </svg>
  );
}

function IconPencil() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </svg>
  );
}

function IconGear() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" />
    </svg>
  );
}

/* Small language control: two tiny segments, the active one lifted. */
function LangToggle() {
  const lang = useLang();
  return (
    <div className="langswitch" role="group" aria-label="Language">
      <button type="button" className={lang === 'ar' ? 'on' : ''} onClick={() => setLang('ar')} aria-label="العربية" title="العربية">
        ع
      </button>
      <button type="button" className={lang === 'en' ? 'on' : ''} onClick={() => setLang('en')} aria-label="English" title="English">
        EN
      </button>
    </div>
  );
}


function LangButton() {
  const lang = useLang();
  return (
    <button
      className={'langbtn' + (lang === 'ar' ? ' on' : '')}
      onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}
      aria-label="Language"
    >
      {lang === 'ar' ? 'عربي' : 'EN'}
    </button>
  );
}

/* ---------- auth ---------- */

const ERR: Record<string, { en: string; ar: string }> = {
  nouser: { en: 'No account with this number.', ar: 'مفيش حساب بالرقم ده.' },
  wrongpass: { en: 'Wrong password.', ar: 'كلمة السر غلط.' },
  suspended: { en: 'This account is suspended.', ar: 'الحساب ده موقوف.' },
  exists: { en: 'This number already has an account.', ar: 'الرقم ده عنده حساب بالفعل.' },
  phone: { en: 'Enter a valid Egyptian mobile number.', ar: 'اكتب رقم موبايل مصري صحيح.' },
  password: { en: 'Password needs at least 6 characters.', ar: 'كلمة السر لازم 6 حروف على الأقل.' },
  name: { en: 'Enter your name.', ar: 'اكتب اسمك.' },
  docs: {
    en: 'Upload a photo of your national ID and your criminal record certificate.',
    ar: 'ارفع صورة البطاقة الوطنية وفيش جنائي.',
  },
  docsave: {
    en: 'The documents could not be saved on this device. Try again from My account.',
    ar: 'المستندات مقدرتش تتحفظ على الجهاز. جرب تاني من حسابي.',
  },
};

function Auth() {
  useLang();
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [role, setRole] = useState<'customer' | 'technician'>('customer');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [area, setArea] = useState('');
  const [pass, setPass] = useState('');
  const [err, setErr] = useState('');
  const [idDoc, setIdDoc] = useState<{ dataUrl: string; w: number; h: number; bytes: number } | null>(null);
  const [crimDoc, setCrimDoc] = useState<{ dataUrl: string; w: number; h: number; bytes: number } | null>(null);
  const [docBusy, setDocBusy] = useState(false);

  async function pickDoc(which: 'id' | 'crim', e: ChangeEvent<HTMLInputElement>) {
    const f = (e.target.files || [])[0];
    e.target.value = '';
    if (!f) return;
    setDocBusy(true);
    try {
      const c = await P.compressImage(f);
      const doc = { dataUrl: c.dataUrl, w: c.w, h: c.h, bytes: c.bytes };
      if (which === 'id') setIdDoc(doc);
      else setCrimDoc(doc);
    } catch (er) {
      setErr('docs');
    }
    setDocBusy(false);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setErr('');
    if (mode === 'in') {
      const res = await S.signIn(phone, pass);
      if (!res.ok) {
        setErr(res.error || 'wrongpass');
        return;
      }
    } else {
      if (role === 'technician' && (!idDoc || !crimDoc)) {
        setErr('docs');
        return;
      }
      const res = await S.signUp({ role, name, phone, password: pass, area });
      if (!res.ok) {
        setErr(res.error || 'name');
        return;
      }
      const created = S.currentUser();
      if (created && role === 'technician' && idDoc && crimDoc) {
        try {
          const idPath = await P.uploadPhoto(idDoc.dataUrl, 'documents/' + created.id, 'id_card');
          const crimPath = await P.uploadPhoto(crimDoc.dataUrl, 'documents/' + created.id, 'criminal');
          const ok = await S.setUserDocs(created.id, idPath, crimPath);
          if (!ok.ok) {
            setErr('docsave');
            return;
          }
        } catch (er) {
          setErr('docsave');
          return;
        }
      }
    }
    const u = S.currentUser();
    navigate(u ? '/' + u.role : '/');
  }

  const errText = err && ERR[err] ? (getLang() === 'ar' ? ERR[err].ar : ERR[err].en) : '';

  return (
    <div className="auth">
      <div className="authcard">
        <img className="markimg" src={BRAND_SRC} alt="Mehnty" />
        <h1>{mode === 'in' ? t('Welcome back', 'أهلاً بيك تاني') : t('Create your account', 'اعمل حسابك')}</h1>
        <p className="sub">
          {mode === 'in'
            ? t('Sign in to manage your requests.', 'سجّل الدخول لإدارة طلباتك.')
            : t('One account for customers and technicians.', 'حساب واحد للعملاء والفنيين.')}
        </p>

        <div className="tabs">
          <button className={'tab' + (mode === 'in' ? ' on' : '')} onClick={() => { setMode('in'); setErr(''); }}>
            {t('Sign in', 'تسجيل الدخول')}
          </button>
          <button className={'tab' + (mode === 'up' ? ' on' : '')} onClick={() => { setMode('up'); setErr(''); }}>
            {t('Create account', 'إنشاء حساب')}
          </button>
        </div>

        {errText && <div className="alert err">{errText}</div>}

        <form onSubmit={submit} noValidate>
          {mode === 'up' && (
            <>
              <div className="field">
                <label className="lab">{t('I am a', 'أنا')}</label>
                <div className="chips">
                  <button
                    type="button"
                    className={'chip' + (role === 'customer' ? ' on' : '')}
                    onClick={() => setRole('customer')}
                  >
                    {t('Customer', 'عميل')}
                  </button>
                  <button
                    type="button"
                    className={'chip' + (role === 'technician' ? ' on' : '')}
                    onClick={() => setRole('technician')}
                  >
                    {t('Technician', 'فني')}
                  </button>
                </div>
              </div>

              <div className="field">
                <label className="lab" htmlFor="name">
                  {t('Full name', 'الاسم بالكامل')}
                </label>
                <input id="name" className="inp" value={name} onChange={(e) => setName(e.target.value)} placeholder={t('Your name', 'اسمك')} />
              </div>
            </>
          )}

          <div className="field">
            <label className="lab" htmlFor="phone">
              {t('Mobile number', 'رقم الموبايل')}
            </label>
            <input
              id="phone"
              className="inp"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="01X XXXX XXXX"
              inputMode="tel"
              dir="ltr"
            />
          </div>

          {mode === 'up' && role === 'technician' && (
            <>
              <div className="field">
                <label className="lab">{t('National ID photo', 'صورة البطاقة')}</label>
                <p className="muted" style={{ marginBottom: 8 }}>
                  {t('Required. The admin sees it when reviewing your account.', 'مطلوبة. الإدارة بتشوفها وقت مراجعة حسابك.')}
                </p>
                {idDoc && (
                  <div className="thumbs">
                    <div className="thumb">
                      <img src={idDoc.dataUrl} alt="" />
                    </div>
                  </div>
                )}
                <label className={'btn ghost sm filebtn' + (docBusy ? ' busy' : '')}>
                  {idDoc ? t('Change photo', 'غيّر الصورة') : t('Upload ID photo', 'ارفع صورة البطاقة')}
                  <input type="file" accept="image/*" onChange={(e) => pickDoc('id', e)} disabled={docBusy} />
                </label>
              </div>
              <div className="field">
                <label className="lab">{t('Criminal record certificate (فيش جنائي)', 'فيش جنائي')}</label>
                <p className="muted" style={{ marginBottom: 8 }}>
                  {t('Required. A photo of the certificate.', 'مطلوب. صورة الفيش.')}
                </p>
                {crimDoc && (
                  <div className="thumbs">
                    <div className="thumb">
                      <img src={crimDoc.dataUrl} alt="" />
                    </div>
                  </div>
                )}
                <label className={'btn ghost sm filebtn' + (docBusy ? ' busy' : '')}>
                  {crimDoc ? t('Change photo', 'غيّر الصورة') : t('Upload certificate', 'ارفع الفيش')}
                  <input type="file" accept="image/*" onChange={(e) => pickDoc('crim', e)} disabled={docBusy} />
                </label>
              </div>
            </>
          )}

          {mode === 'up' && role === 'technician' && (
            <div className="field">
              <label className="lab" htmlFor="area">
                {t('Service area', 'منطقة الخدمة')}
              </label>
              <input id="area" className="inp" value={area} onChange={(e) => setArea(e.target.value)} placeholder={t('Area you work in', 'المنطقة اللي بتشتغل فيها')} />
            </div>
          )}

          <div className="field">
            <label className="lab" htmlFor="pass">
              {t('Password', 'كلمة السر')}
            </label>
            <input
              id="pass"
              className="inp"
              type="password"
              value={pass}
              onChange={(e) => setPass(e.target.value)}
              placeholder={t('At least 6 characters', '6 حروف على الأقل')}
            />
          </div>

          <button className="btn block" type="submit">
            {mode === 'in' ? t('Sign in', 'تسجيل الدخول') : t('Create account', 'إنشاء حساب')}
          </button>
        </form>

        <div className="demo">
          {t('Demo admin account: ', 'حساب الأدمن التجريبي: ')}
          <code>01000000000</code> · <code>admin1234</code>
        </div>
        <div style={{ marginTop: 12, textAlign: 'center' }}>
          <LangButton />
        </div>
      </div>
    </div>
  );
}

/* ---------- shell ---------- */

export default function App() {
  useDB();
  useLang();
  const [booted, setBooted] = useState(S.isReady());
  useEffect(() => {
    if (booted) return;
    let alive = true;
    S.boot().then(() => alive && setBooted(true));
    return () => {
      alive = false;
    };
  }, [booted]);
  const raw = usePath();
  const path = routeOf(raw);
  const user = S.currentUser();
  const sub = path.split('/').filter(Boolean);

  useEffect(() => {
    initLang();
  }, []);

  if (!booted) {
    return (
      <div className="auth">
        <div className="authcard">
          <img className="markimg" src={BRAND_SRC} alt="Mehnty" />
          <p className="sub">{t('Loading...', 'بتحميل...')}</p>
        </div>
      </div>
    );
  }
  if (!user) return <Auth />;

  const home = '/' + user.role;
  let section = sub[0] || user.role;

  const openSections = ['account', 'settings', 'tech', 'notifications', user.role];
  if (openSections.indexOf(section) < 0) {
    section = user.role;
    sub.length = 0;
    sub.push(user.role);
  }
  if (user.role === 'admin' && section === 'admin' && sub.length === 0) sub.push('admin');

  let view = null;
  if (section === 'tech' && sub[1]) {
    view = <TechProfilePage id={sub[1]} user={user} navigate={navigate} />;
  } else if (section === 'notifications') {
    view = <NotificationsPage user={user} navigate={navigate} />;
  } else if (section === 'account') {
    view = <AccountPage user={user} navigate={navigate} />;
  } else if (section === 'settings') {
    view = <SettingsPage user={user} navigate={navigate} />;
  } else if (section === 'customer' && user.role === 'customer') {
    view = <CustomerPage user={user} sub={sub.slice(1)} navigate={navigate} />;
  } else if (section === 'technician' && user.role === 'technician') {
    view = <TechnicianPage user={user} sub={sub.slice(1)} navigate={navigate} />;
  } else if (section === 'admin' && user.role === 'admin') {
    view = <AdminPage user={user} sub={sub.slice(1)} navigate={navigate} />;
  } else {
    view = <div className="wrap"><p className="muted">Not found.</p></div>;
  }

  const roleLabel = user.role === 'customer' ? t('Customer', 'عميل') : user.role === 'technician' ? t('Technician', 'فني') : t('Admin', 'الإدارة');

  return (
    <div className="app">
      <header className="topbar">
        <a
          className="brand"
          href={BASE + home}
          onClick={(e) => {
            e.preventDefault();
            navigate(home);
          }}
          aria-label="Mehnty"
        >
          <img className="brandmark" src={BRAND_SRC} alt="Mehnty" />
          <img className="brandword" src={BRAND_WORD} alt="" aria-hidden="true" />
        </a>
        <span className="spacer" />
        <button
          type="button"
          className={'hdrbtn' + (section === 'notifications' ? ' on' : '')}
          onClick={() => navigate('/notifications')}
          aria-label={t('Notifications', 'التنبيهات')}
          title={t('Notifications', 'التنبيهات')}
        >
          <IconBell />
          {S.notifications(user.id).filter((x) => !x.read).length > 0 && <span className="badge">{S.notifications(user.id).filter((x) => !x.read).length}</span>}
        </button>
        <LangToggle />
        <button
          type="button"
          className={'hdravatar' + (section === 'account' || section === 'settings' ? ' on' : '')}
          onClick={() => navigate('/account')}
          aria-label={t('Account', 'الحساب')}
          title={t('Account', 'الحساب')}
        >
          {user.name.slice(0, 1).toUpperCase()}
        </button>
      </header>
      <main>{view}</main>
    </div>
  );
}
