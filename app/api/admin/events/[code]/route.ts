import { getStore } from "@/lib/server/store";
import { checkPin } from "@/lib/server/auth";
import { cleanText, error, isUuid, json, readJson, requireAdmin } from "@/lib/server/http";
import { LIMITS } from "@/lib/types";

interface Patch {
  title: string;
  uploadEnabled: boolean;
  /** 고정할 사진 id. null이면 고정 해제 */
  pinnedPhotoId: string | null;
}

/** 행사 이름, 업로드 on/off, 대형 화면 고정 사진 변경 */
export async function PATCH(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const denied = await requireAdmin();
  if (denied) return denied;
  const { code } = await params;
  const body = await readJson<Patch>(req);
  const store = getStore();
  const patch: { title?: string; upload_enabled?: boolean; pinned_photo_id?: string | null } = {};

  if (body.title !== undefined) {
    const title = cleanText(body.title, LIMITS.titleMax);
    if (!title) return error(400, "행사 이름을 입력하세요.");
    patch.title = title;
  }
  if (typeof body.uploadEnabled === "boolean") patch.upload_enabled = body.uploadEnabled;

  if (body.pinnedPhotoId === null) {
    patch.pinned_photo_id = null;
  } else if (body.pinnedPhotoId !== undefined) {
    if (!isUuid(body.pinnedPhotoId)) return error(400, "잘못된 사진입니다.");
    const photo = await store.getPhoto(body.pinnedPhotoId);
    if (!photo || photo.event_code !== code) return error(404, "사진을 찾을 수 없습니다.");
    if (photo.status !== "approved") return error(409, "승인된 사진만 고정할 수 있습니다.");
    patch.pinned_photo_id = photo.id;
  }

  const ev = await store.updateEvent(code, patch);
  if (!ev) return error(404, "행사를 찾을 수 없습니다.");
  return json({ event: ev });
}

/**
 * 행사 삭제: 로그인 상태여도 PIN을 한 번 더 확인한다.
 * 행사·사진 기록을 지운 뒤 사진 파일(원본·썸네일)까지 저장소에서 지운다. 되돌릴 수 없다.
 */
export async function DELETE(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const denied = await requireAdmin();
  if (denied) return denied;
  const { code } = await params;
  const { pin } = await readJson<{ pin: string }>(req);
  if (typeof pin !== "string" || !checkPin(pin.trim())) {
    await new Promise((r) => setTimeout(r, 800)); // 무차별 대입 속도를 늦춘다
    // 401이 아니라 403: 로그인이 풀린 것이 아니라 PIN만 틀린 것
    return error(403, "PIN이 올바르지 않습니다.");
  }

  const store = getStore();
  const ev = await store.getEvent(code);
  if (!ev) return error(404, "행사를 찾을 수 없습니다.");
  const photos = await store.listPhotos(code, ["uploading", "pending", "approved", "rejected"]);
  await store.deleteEvent(code);
  try {
    await store.removeObjects(photos.flatMap((p) => [p.storage_path, p.thumb_path]));
  } catch (e) {
    // 기록은 이미 지워졌다. 남은 파일은 화면 어디에도 나오지 않으므로 기록만 남긴다.
    console.error("event files cleanup failed:", code, (e as Error).message);
  }
  return json({ ok: true, deletedPhotos: photos.length });
}
