// Khung "Cách chơi" ngắn, tự mở ở lần xem đầu tiên trên máy này.
import { useState } from 'react';
import { prefs, setPrefs } from '../prefs';

export function HowTo({ id, steps }: { id: string; steps: string[] }) {
  const [first] = useState(() => !prefs.told.includes(id));
  return (
    <details className="panel howto" open={first} onToggle={() => { if (!prefs.told.includes(id)) setPrefs({ told: [...prefs.told, id] }); }}>
      <summary>Cách chơi</summary>
      <ol>{steps.map((x) => <li key={x}>{x}</li>)}</ol>
    </details>
  );
}
