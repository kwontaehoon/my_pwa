"use server";

import { createClient } from "@/utils/supabase/server";
import webpush, { PushSubscription as WebPushSubscription } from "web-push";

// 1. VAPID Details 설정 (URL 형식으로 수정되어 있음)
webpush.setVapidDetails(
  "mailto:gju04195@gmail.com",
  process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
  process.env.VAPID_PRIVATE_KEY!
);

// --- DB 연동이 필요 없는 경우 (테스트 목적) ---
// const subscriptions = new Map<string, WebPushSubscription>();


// 2. 구독 정보 저장 (여러 구독자 지원)
export async function subscribeUser(sub: WebPushSubscription) {

  // subscriptions.set(sub.endpoint, sub); 
  // console.log(`새 구독자 저장됨. 현재 구독자 수: ${subscriptions}`);


  console.log("구독 정보 저장", sub.endpoint);
  const supabase = await createClient();
  const { data: instruments } = await supabase.from("boards").select();
  console.log(instruments);

  const { data, error } = await supabase
    .from("subscriptions")
    .insert({ endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth })
    .select();

  if (error) {
    console.error("Supabase 구독 정보 저장 오류:", error);
    return { success: false, error: error.message };
  } else {
    console.log(`새 구독자 저장 성공. Endpoint: ${sub.endpoint}`);
    console.log(`현재 구독자 수: ${data.length}`);
    return { success: true };
  }
}

// 3. 구독 해지 (여러 구독자 지원)
export async function unsubscribeUser(endpoint: string) {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("subscriptions")
    .delete()
    .eq("endpoint", endpoint)
    .select();

  if (error) {
    console.error("Supabase 구독 해지 오류:", error);
    return { success: false, error: error.message };
  } else {
    console.log(`기존 구독자 해지 성공. Endpoint: ${endpoint}`);
    console.log(`현재 구독자 수: ${data.length - 1}`);
    return { success: true };
  }
}

// 4. 알림 전송 (모든 구독자에게 전송)
export async function sendNotification(message: string) {
  // DB 연동 시: const activeSubs = await db.subscriptions.findMany();

  // const activeSubs = Array.from(subscriptions.values());
  const supabase = await createClient();
  const { data, error } = await supabase.from("subscriptions").select();

  if (error) {
    console.log("error")
  } else {
    if (data.length === 0) {
      console.warn("경고: 현재 구독자가 없습니다. 알림이 전송되지 않았습니다.");
      return { success: false, error: "No subscription available" };
    }

    const notificationPayload = JSON.stringify({
      title: "새 알림이 도착했습니다!",
      body: message,
      icon: "/icon.png",
    });

    // 모든 활성 구독자에게 알림을 보냅니다.
    const results = await Promise.all(
      data.map(async (subscription) => {
        try {
          await webpush.sendNotification({
            endpoint: subscription.endpoint,
            expirationTime: null,
            keys: {
              p256dh: subscription.p256dh,
              auth: subscription.auth
            }
          }, notificationPayload);
          return { success: true, endpoint: subscription.endpoint };

        } catch (error) {
          // 구독이 더 이상 유효하지 않은 경우 (예: 브라우저가 구독 해지)
          if (
            error instanceof Error &&
            "statusCode" in error &&
            error.statusCode === 410
          ) {
            // DB에서 해당 구독 정보를 삭제해야 합니다.
            console.error(`만료된 구독 해지 필요: ${subscription.endpoint}`);
            // DB 삭제 로직 호출: unsubscribeUser(subscription.endpoint);
          } else {
            console.error("푸시 알림 전송 오류:", error);
          }
          return {
            success: false,
            endpoint: subscription.endpoint,
            error: "Failed to send",
          };
        }
      })
    );

    // 전송 결과에 대한 간단한 요약 반환
    const failures = results.filter((r) => !r.success).length;
    console.log(`총 ${results.length}명 중 ${failures}명에게 전송 실패.`);

    return { success: failures === 0, failures: failures };
  }
}
