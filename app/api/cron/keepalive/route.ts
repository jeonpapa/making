import { getStore } from "@/lib/server/store";
import { error, json } from "@/lib/server/http";

/**
 * 데이터베이스 깨우기: Vercel 예약 작업(vercel.json의 crons)이 하루 한 번 호출한다.
 * Supabase 무료 프로젝트는 1주일 동안 요청이 없으면 일시정지되므로, 가벼운 조회로 활동을 남긴다.
 * CRON_SECRET이 설정돼 있으면 Vercel이 보내는 "Authorization: Bearer <CRON_SECRET>"만 받는다.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) {
    return error(401, "unauthorized");
  }
  const started = Date.now();
  try {
    await getStore().getEvent("keepalive");
  } catch (e) {
    console.error("keepalive failed:", (e as Error).message);
    return error(503, "database unreachable");
  }
  return json({ ok: true, ms: Date.now() - started });
}
