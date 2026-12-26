// A5: 테스트 알림은 서버 브로드캐스트(POST /api/push/test, 시크릿 필요·전 구독자 발송)를 쓰지 않고
// 현재 기기의 서비스워커 등록으로 로컬 알림을 띄워 권한·표시 경로를 확인한다.
export interface LocalNotificationRegistration {
  showNotification(
    title: string,
    options: { body: string; tag: string; data: { url: string; noticeUrl: string } }
  ): Promise<void>;
}

export type TestNotificationOutcome = 'shown' | 'denied' | 'failed';

export async function showTestNotification(
  registration: LocalNotificationRegistration,
  permission: string,
  now: number = Date.now()
): Promise<TestNotificationOutcome> {
  if (permission !== 'granted') return 'denied';
  try {
    await registration.showNotification('썬데이 메이플 알림 테스트', {
      body: '이 알림이 보이면 알림 설정이 정상이에요.',
      tag: `sunday-test-${now}`,
      data: { url: '/', noticeUrl: '' },
    });
    return 'shown';
  } catch {
    return 'failed';
  }
}
