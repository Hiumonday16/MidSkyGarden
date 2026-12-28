// Màn mở chậu cho mẫu Huyền Thoại và Thần Thoại, chỉ hiện ở lần đầu tiên có được.
import { useEffect, useRef, useState } from 'react';
import { RARITIES, potDef } from '../core/config';
import { sfx } from '../sound';
import { bus } from '../store';
import { Nature, Perks, PotImg, Power } from './bits';

export function Reveal() {
  const [def, setDef] = useState<string | null>(null);
  const [lit, setLit] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => bus.on('reveal', (d) => { setLit(false); setDef(d); sfx('charge'); }), []);
  useEffect(() => {
    if (!def) return;
    button.current?.focus();
    const t = setTimeout(() => { setLit(true); sfx('flash'); }, 1300);
    return () => clearTimeout(t);
  }, [def]);
  if (!def) return null;
  const d = potDef(def), r = RARITIES[d.rarity];
  return (
    <div className={`reveal ${lit ? 'lit' : ''}`} role="dialog" aria-modal="true" aria-label={lit ? `Chậu mới: ${d.name}` : 'Một chậu rất hiếm'} style={{ '--rarity': r.color } as React.CSSProperties}>
      <div className="lit-pot"><div className="rays" aria-hidden /><PotImg def={def} size={220} /></div>
      <h2>{lit ? d.name : 'Có gì đó đang tỏa sáng…'}</h2>
      {lit && <><p><b>{r.name}</b></p><p className="tale">{d.story}</p><Nature def={def} /><Perks rarity={d.rarity} /><Power def={def} /></>}
      <button ref={button} className="primary" onClick={() => (lit ? setDef(null) : setLit(true))}>{lit ? 'Thêm vào bộ sưu tập' : 'Mở ngay'}</button>
    </div>
  );
}
