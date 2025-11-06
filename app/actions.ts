'use server'

import webpush, { PushSubscription as WebPushSubscription } from 'web-push'

// 1. VAPID Details 설정 (URL 형식으로 수정되어 있음)
webpush.setVapidDetails(
  'mailto:gju04195@gmail.com',
  process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
  process.env.VAPID_PRIVATE_KEY!
)

// ⭐ 중요 수정: 서버 액션 간에 상태를 유지할 수 없으므로,
//    실제 환경에서는 이 배열 대신 데이터베이스(DB)를 사용해야 합니다.
//    여기서는 DB 역할을 흉내 내기 위해 Map을 사용합니다. (key: endpoint)
//    Next.js의 개발 모드에서는 모듈 캐싱 때문에 잠시 상태가 유지될 수 있으나, 프로덕션에서는 작동하지 않습니다.
const subscriptions = new Map<string, WebPushSubscription>();

// --- DB 연동이 필요 없는 경우 (테스트 목적) ---
// const subscriptions: PushSubscription[] = [];

// 2. 구독 정보 저장 (여러 구독자 지원)
export async function subscribeUser(sub: WebPushSubscription) {
  // 실제 DB 로직: await db.subscriptions.upsert({ where: { endpoint: sub.endpoint }, update: sub, create: sub })

  // 임시 Map 저장: endpoint를 키로 사용하여 저장 (중복 구독 방지)
  subscriptions.set(sub.endpoint, sub); 
  console.log(`새 구독자 저장됨. 현재 구독자 수: ${subscriptions.size}`);
  
  return { success: true };
}

// 3. 구독 해지 (여러 구독자 지원)
export async function unsubscribeUser(endpoint: string) {
  // 실제 DB 로직: await db.subscriptions.delete({ where: { endpoint } })

  // 임시 Map에서 제거
  if (subscriptions.has(endpoint)) {
      subscriptions.delete(endpoint);
      console.log(`구독 해지됨. 현재 구독자 수: ${subscriptions.size}`);
  }
  return { success: true };
}

// 4. 알림 전송 (모든 구독자에게 전송)
export async function sendNotification(message: string) {
  // DB 연동 시: const activeSubs = await db.subscriptions.findMany();
  const activeSubs = Array.from(subscriptions.values()); // Map의 모든 값 가져오기

  if (activeSubs.length === 0) {
    // throw 대신 경고를 출력하고 종료하는 것이 더 일반적입니다.
    console.warn('경고: 현재 구독자가 없습니다. 알림이 전송되지 않았습니다.');
    return { success: false, error: 'No subscription available' };
  }

  const notificationPayload = JSON.stringify({
    title: '새 알림이 도착했습니다!',
    body: message,
    icon: '/icon.png',
  });

  // 모든 활성 구독자에게 알림을 보냅니다.
  const results = await Promise.all(
    activeSubs.map(async (subscription) => {
      try {
        await webpush.sendNotification(subscription, notificationPayload);
        return { success: true, endpoint: subscription.endpoint };
      } catch (error) {
        // 구독이 더 이상 유효하지 않은 경우 (예: 브라우저가 구독 해지)
        if (error instanceof Error && 'statusCode' in error && error.statusCode === 410) {
          // DB에서 해당 구독 정보를 삭제해야 합니다.
          console.error(`만료된 구독 해지 필요: ${subscription.endpoint}`);
          // DB 삭제 로직 호출: unsubscribeUser(subscription.endpoint);
        } else {
          console.error('푸시 알림 전송 오류:', error);
        }
        return { success: false, endpoint: subscription.endpoint, error: 'Failed to send' };
      }
    })
  );

  // 전송 결과에 대한 간단한 요약 반환
  const failures = results.filter(r => !r.success).length;
  console.log(`총 ${results.length}명 중 ${failures}명에게 전송 실패.`);
  
  return { success: failures === 0, failures: failures };
}