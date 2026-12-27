import { useEffect, useState } from 'react';
import { extractVersionAsset } from '../site-update.ts';

const CHECK_INTERVAL_MS = 15 * 60_000;
const MIN_CHECK_GAP_MS = 60_000;

// 새 배포 감지: 가시 탭에서만 주기적으로(15분) + 화면 복귀 시(최소 60초 간격)
// 정적 /version.json을 받아 현재 로드된 JS 해시와 비교한다.
// 다르면(새 main 배포 감지) 즉시 강제 새로고침한다.
// dev(HMR) 환경에서는 번들 해시가 없어 동작하지 않는다.
export function useSiteUpdate(): boolean {
  const [updateAvailable, setUpdateAvailable] = useState(false);

  useEffect(() => {
    const currentSrc =
      document
        .querySelector('script[src*="/assets/index-"]')
        ?.getAttribute('src') ?? null;
    if (!currentSrc) return;

    let cancelled = false;
    let lastCheckedAt = 0;
    const check = async () => {
      if (document.visibilityState !== 'visible') return;
      const now = Date.now();
      if (now - lastCheckedAt < MIN_CHECK_GAP_MS) return;
      lastCheckedAt = now;
      try {
        const res = await fetch('/version.json', {
          cache: 'no-store',
          headers: { accept: 'application/json' },
        });
        if (!res.ok) return;
        const nextSrc = extractVersionAsset(await res.text());
        if (!cancelled && nextSrc && nextSrc !== currentSrc) {
          // 새 배포 감지 시 즉시 새로고침한다. reload가 막히는 환경을 위해 배너도 함께 켠다.
          setUpdateAvailable(true);
          window.location.reload();
          return;
        }
        if ('serviceWorker' in navigator) {
          navigator.serviceWorker
            .getRegistration()
            .then((reg) => reg?.update())
            .catch(() => {});
        }
      } catch {
        // 네트워크 실패 시 다음 주기에 재시도
      }
    };

    const timer = window.setInterval(() => void check(), CHECK_INTERVAL_MS);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') void check();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  return updateAvailable;
}
