import { useEffect, useState } from 'react';
import { getToastState, showToastGlobal, subscribeToast } from '../toast-store.ts';

export function useToast() {
  const [state, setState] = useState(getToastState());

  useEffect(() => subscribeToast(() => setState(getToastState())), []);

  const showToast = (text: string) => {
    showToastGlobal(text);
  };

  return { message: state.message, toastKey: state.toastKey, showToast };
}
