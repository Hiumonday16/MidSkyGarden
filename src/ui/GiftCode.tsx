// Nhập mã quà. Mã nằm ở server nên bản offline không có.
import { useEffect, useRef, useState } from 'react';
import type { Pot } from '../core/game';
import { potDef } from '../core/config';
import { sfx } from '../sound';
import { PotImg, prizeText, social, useBusy } from './bits';

export function CodeSheet({ openPots }: { openPots: () => void }) {
  const [code, setCode] = useState('');
  const [got, setGot] = useState<{ text: string; pots: Pot[] } | null>(null);
  const [busy, run] = useBusy();
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { input.current?.focus(); }, []);
  return (
    <>
      <p>Mỗi vườn dùng mỗi mã một lần. Không phân biệt chữ hoa, chữ thường.</p>
      <form className="row" onSubmit={(e) => { e.preventDefault(); void run(async () => {
        const r = await social({ type: 'redeem', code });
        if (!r) return;
        setCode('');
        setGot({ text: prizeText(r), pots: r.pots });
        sfx('level');
      }); }}>
        <input ref={input} className="grow" aria-label="Mã quà tặng" placeholder="Nhập mã" maxLength={32} autoCapitalize="characters" autoComplete="off" spellCheck={false} value={code} onChange={(e) => setCode(e.target.value)} />
        <button className="primary" disabled={busy || !code.trim()}>{busy ? 'Đang kiểm tra…' : 'Nhận quà'}</button>
      </form>
      {got && (
        <div className="panel center" role="status">
          <b>Bạn nhận được {got.text}{got.pots.length > 0 && ` và ${got.pots.length} chậu`}</b>
          {got.pots.length > 0 && <>
            <div className="odds gifts">{got.pots.map((p) => <figure key={p.id}><PotImg def={p.def} size={58} /><figcaption><small>{potDef(p.def).name}</small></figcaption></figure>)}</div>
            <button onClick={openPots}>Xem kho chậu</button>
          </>}
        </div>
      )}
    </>
  );
}
