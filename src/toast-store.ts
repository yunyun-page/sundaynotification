// C3: Vanilla toast store(의존성 없음). 컴포넌트는 useToast 훅으로 구독한다.
type Listener = () => void;

let message: string | null = null;
let toastKey = 0;
let hideTimer: number | undefined;
const listeners = new Set<Listener>();

function notify(): void {
  for (const listener of listeners) listener();
}

export function getToastState(): { message: string | null; toastKey: number } {
  return { message, toastKey };
}

export function showToastGlobal(text: string): void {
  if (typeof window === 'undefined') return;
  window.clearTimeout(hideTimer);
  message = text;
  toastKey += 1;
  notify();
  hideTimer = window.setTimeout(() => {
    message = null;
    notify();
  }, 2800) as unknown as number;
}

export function subscribeToast(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
