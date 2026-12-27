import { useCallback, useEffect, useRef, useState } from 'react';

const TOAST_DURATION_MS = 2800;

export function useToast() {
  const [state, setState] = useState<{ message: string | null; toastKey: number }>({
    message: null,
    toastKey: 0,
  });
  const hideTimerRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    return () => {
      window.clearTimeout(hideTimerRef.current);
    };
  }, []);

  const showToast = useCallback((text: string) => {
    if (typeof window === 'undefined') return;
    window.clearTimeout(hideTimerRef.current);
    setState((prev) => ({ message: text, toastKey: prev.toastKey + 1 }));
    hideTimerRef.current = window.setTimeout(() => {
      setState((prev) => ({ ...prev, message: null }));
    }, TOAST_DURATION_MS);
  }, []);

  return { message: state.message, toastKey: state.toastKey, showToast };
}
