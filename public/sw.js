// 업데이트된 서비스 워커가 바로 활성화되도록 (캐시 없이 푸시만 처리하므로 안전)
self.addEventListener('install', () => {
  self.skipWaiting?.();
});

// 설치 가능성 판정용 fetch 핸들러: 캐시는 하지 않고 실제 요청을 그대로 통과시킨다.
self.addEventListener('fetch', () => {});

self.addEventListener('push', (event) => {
  let payload = {
    title: '썬데이 메이플',
    body: '새로운 썬데이 메이플 이벤트가 도착했어요!',
    image: '',
    url: '/',
    noticeUrl: '',
    tag: 'sunday-maple',
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      if (parsed && typeof parsed === 'object') {
        payload = { ...payload, ...parsed };
      }
    } catch {
      const text = event.data.text();
      if (text) payload.body = text;
    }
  }

  const options = {
    body: payload.body,
    tag: payload.tag || 'sunday-maple',
    // A2: 기본 재알림 끔(피로 방지). 수정 푸시(payload.renotify === true)일 때만 재알림.
    renotify: payload.renotify === true,
    data: {
      url: payload.url || '/',
      noticeUrl: payload.noticeUrl || '',
    },
  };

  // A1: 알림 액션 버튼(공지 보기). 페이로드 actions는 [{action, title}] 배열.
  if (Array.isArray(payload.actions)) {
    const actions = payload.actions
      .filter((a) => a && typeof a.action === 'string' && typeof a.title === 'string')
      .map((a) => ({ action: a.action, title: a.title }));
    if (actions.length > 0) options.actions = actions;
  }

  // 유효한 https 이미지 썸네일이 있을 때만 image를 설정한다.
  if (payload.image && /^https:\/\//i.test(payload.image)) {
    options.image = payload.image;
  }

  event.waitUntil(self.registration.showNotification(payload.title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  // A1: 클릭(기본·액션 버튼 공지 보기)은 공식 공지(noticeUrl)를 우선으로 연다.
  const rawUrl = data.noticeUrl || data.url || '/';
  let targetUrl = self.location.origin + '/';
  let isSameOrigin = true;
  try {
    const resolved = new URL(rawUrl, self.location.origin);
    if (resolved.origin === self.location.origin || resolved.protocol === 'https:') {
      targetUrl = resolved.toString();
      isSameOrigin = resolved.origin === self.location.origin;
    }
  } catch {
    // fallback to origin root
  }

  event.waitUntil(
    isSameOrigin && event.action !== 'open_notice'
      ? self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientsList) => {
          for (const client of clientsList) {
            if (client.url.startsWith(self.location.origin) && 'focus' in client) {
              return client.focus();
            }
          }
          return self.clients.openWindow(targetUrl);
        })
      : self.clients.openWindow(targetUrl)
  );
});
