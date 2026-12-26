type Toast = { id: number; text: string; tone: string };
let id = 0;
const subs = new Set<(t: Toast) => void>();
export const toast = (text: string, tone: 'good' | 'bad' | 'info' = 'info') => subs.forEach((f) => f({ id: ++id, text, tone }));
export const onToast = (f: (t: Toast) => void) => { subs.add(f); return () => { subs.delete(f); }; };
