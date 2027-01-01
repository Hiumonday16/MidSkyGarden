import { useEffect, useRef, useState } from 'react';
import type { Brief } from '../core/social';
import { erase, logout } from '../remote';
import { store, useGame } from '../store';
import { fmt, social, useBusy } from './bits';
import { toast } from './toast';

interface GoogleId {
  initialize(o: { client_id: string; callback: (r: { credential: string }) => void }): void;
  renderButton(el: HTMLElement, o: object): void;
  disableAutoSelect(): void;
}
const gis = () => (window as { google?: { accounts: { id: GoogleId } } }).google?.accounts.id;
let loading: Promise<void> | null = null;
const loadGoogle = () => (loading ??= new Promise((ok, no) => {
  const s = document.createElement('script');
  s.src = 'https://accounts.google.com/gsi/client';
  s.onload = () => ok();
  s.onerror = () => { loading = null; no(new Error('Không tải được nút đăng nhập Google')); };
  document.head.append(s);
}));

export function SignIn() {
  const s = useGame();
  const box = useRef<HTMLDivElement>(null);
  const [choose, setChoose] = useState<{ here: Brief; account: Brief; credential: string } | null>(null);
  const [error, setError] = useState('');
  const [busy, run] = useBusy();
  const id = store.googleId;

  const enter = (credential: string, swap = false) => run(async () => {
    try {
      const c = await store.signIn(credential, swap);
      if (c) return setChoose({ ...c, credential });
      toast('Đã đăng nhập', 'good');
    } catch (e) { toast((e as Error).message, 'bad'); }
  });
  const cb = useRef(enter);
  cb.current = enter;

  useEffect(() => {
    if (!id || choose) return;
    let alive = true;
    loadGoogle().then(() => {
      if (!alive || !box.current) return;
      gis()!.initialize({ client_id: id, callback: (r) => void cb.current(r.credential) });
      gis()!.renderButton(box.current, { theme: 'outline', size: 'large', text: 'signin_with', shape: 'pill', locale: 'vi' });
    }).catch((e: Error) => alive && setError(e.message));
    return () => { alive = false; };
  }, [id, choose]);

  if (!id) return <p className="muted">Đăng nhập Google chưa được bật trên server này.</p>;
  if (choose) return (
    <div className="panel">
      <b>Tài khoản này đã có vườn cấp {choose.account.level}, {choose.account.tiers} tầng, {fmt(choose.account.gold)} Gold.</b>
      <p>Nếu mở vườn đó, vườn khách trên máy này (cấp {choose.here.level}, {choose.here.tiers} tầng) sẽ không vào lại được.</p>
      <div className="row wrap">
        <button disabled={busy} onClick={() => setChoose(null)}>Ở lại vườn này</button>
        <button className="primary" disabled={busy} onClick={() => enter(choose.credential, true)}>Mở vườn của tài khoản</button>
      </div>
    </div>
  );
  return (
    <div className="panel center">
      <b>Đăng nhập để giữ vườn này</b>
      <small>Vườn cấp {s.level} sẽ gắn với tài khoản Google của bạn và mở được trên mọi máy. Game không lưu Gmail và không cho ai thấy.</small>
      <div ref={box} className="google" />
      {error && <p>{error}</p>}
    </div>
  );
}

export function NameForm({ done }: { done?: () => void }) {
  const [name, setName] = useState(store.account.name ?? '');
  const [busy, run] = useBusy();
  return (
    <form className="row" onSubmit={(e) => { e.preventDefault(); void run(async () => { if (await social({ type: 'name', name })) { toast('Đã lưu tên', 'good'); done?.(); } }); }}>
      <input className="grow" aria-label="Tên người chơi" placeholder="Tên người chơi" value={name} maxLength={20} onChange={(e) => setName(e.target.value)} />
      <button className="primary" disabled={busy || name.trim().length < 3}>Lưu tên</button>
    </form>
  );
}

/** Chặn các phần cần tài khoản cho tới khi đã đăng nhập và có tên. */
export function MembersOnly({ children }: { children: React.ReactNode }) {
  useGame();
  if (!store.account.signedIn) return <SignIn />;
  if (!store.account.name) return (
    <div className="panel">
      <b>Chọn tên hiện với người chơi khác</b>
      <NameForm />
      <small>Dài 3–20 ký tự, gồm chữ, số và dấu cách. Đừng dùng họ tên thật.</small>
    </div>
  );
  return children;
}

export function AccountSettings() {
  useGame();
  const a = store.account;
  const [busy, run] = useBusy();
  return (
    <>
      <h3>Tài khoản</h3>
      {a.signedIn ? (
        <>
          <NameForm />
          <div className="row">
            <span className="grow muted">Đã đăng nhập bằng Google.</span>
            <button disabled={busy} onClick={() => run(async () => {
              try { await logout(); gis()?.disableAutoSelect(); location.reload(); } catch (e) { toast((e as Error).message, 'bad'); }
            })}>Đăng xuất</button>
          </div>
        </>
      ) : <SignIn />}
      <p><a href="/terms">Điều khoản sử dụng</a> · <a href="/privacy">Chính sách riêng tư</a></p>
      {store.support && <p>Cần giúp hoặc báo lỗi: <a href={`mailto:${store.support}?subject=${encodeURIComponent(`MidSkyGarden ${store.player}`)}`}>{store.support}</a></p>}
    </>
  );
}

/** Người chơi tự xóa tài khoản, phải gõ đúng chữ để tránh bấm nhầm. */
export function DeleteAccount() {
  const [open, setOpen] = useState(false), [word, setWord] = useState('');
  const [busy, run] = useBusy();
  if (!open) return <button onClick={() => setOpen(true)}>Xóa tài khoản và vườn…</button>;
  return (
    <form className="panel" onSubmit={(e) => { e.preventDefault(); void run(async () => {
      try { await erase(); gis()?.disableAutoSelect(); location.replace(location.pathname); } catch (x) { toast((x as Error).message, 'bad'); }
    }); }}>
      <b>Xóa hẳn vườn, chậu, bạn bè và tên của bạn. Không lấy lại được.</b>
      <label className="field">Gõ XÓA để xác nhận<input value={word} autoComplete="off" onChange={(e) => setWord(e.target.value)} /></label>
      <div className="row"><button type="button" className="grow" onClick={() => { setOpen(false); setWord(''); }}>Giữ lại</button>
        <button className="danger grow" disabled={busy || word.trim().toUpperCase() !== 'XÓA'}>Xóa vĩnh viễn</button></div>
    </form>
  );
}

export function ShareLink() {
  useGame();
  const a = store.account;
  const [busy, run] = useBusy();
  const link = a.code && `${location.origin}${location.pathname}?vuon=${a.code}`;
  return (
    <>
      <h3>Link vườn công khai</h3>
      <p className="muted">Ai có link đều xem được vườn và ghé Tiệm Mây, không sửa được và không thấy Gold hay kho của bạn.</p>
      {link ? (
        <div className="row wrap">
          <button className="primary" onClick={async () => {
            try { await navigator.clipboard.writeText(link); toast('Đã sao chép link vườn', 'good'); } catch { toast(link); }
          }}>Sao chép link</button>
          <button disabled={busy} onClick={() => run(() => social({ type: 'share', on: false }))}>Tắt link</button>
        </div>
      ) : <button disabled={busy} onClick={() => run(() => social({ type: 'share', on: true }))}>Tạo link vườn</button>}
    </>
  );
}
