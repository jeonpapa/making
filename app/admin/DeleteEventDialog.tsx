"use client";

import { useEffect, useState } from "react";
import type { EventRow } from "@/lib/types";
import { api } from "./useAdmin";

/** 행사 삭제 확인 창: 함께 지워질 사진 수를 보여 주고, PIN을 다시 받아야 삭제한다. */
export default function DeleteEventDialog({
  event,
  onClose,
  onDeleted,
}: {
  event: EventRow;
  onClose: () => void;
  onDeleted: (deletedPhotos: number) => void;
}) {
  const [photoCount, setPhotoCount] = useState<number | null>(null);
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    api<{ photos: unknown[] }>(`/api/admin/events/${encodeURIComponent(event.code)}/photos`)
      .then((d) => setPhotoCount(d.photos.length))
      .catch(() => setPhotoCount(null));
  }, [event.code]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !busy && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onClose]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      const res = await api<{ deletedPhotos: number }>(
        `/api/admin/events/${encodeURIComponent(event.code)}`,
        "DELETE",
        { pin },
      );
      onDeleted(res.deletedPhotos);
    } catch (e) {
      setErr((e as Error).message);
      setPin("");
      setBusy(false);
    }
  }

  return (
    <div className="dialog-backdrop" onClick={() => !busy && onClose()}>
      <form className="dialog" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        <h2>행사 삭제</h2>
        <p>
          <strong>{event.title}</strong>
          <span className="muted"> (코드 {event.code})</span>
        </p>
        <div className="notice bad">
          이 행사와{" "}
          <strong>{photoCount === null ? "모든" : `사진 ${photoCount}장`}</strong>이 서버에서 완전히 지워집니다.{" "}
          <strong>되돌릴 수 없습니다.</strong> 사진이 필요하면 먼저 승인 화면에서 ZIP으로 내려받으세요.
        </div>
        <div className="field" style={{ marginTop: 14 }}>
          <label htmlFor="del-pin">확인을 위해 관리자 PIN을 입력하세요</label>
          <input
            id="del-pin"
            className="input"
            type="password"
            autoComplete="current-password"
            autoFocus
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            disabled={busy}
          />
        </div>
        {err && <div className="notice bad" style={{ marginBottom: 12 }}>{err}</div>}
        <div className="toolbar" style={{ justifyContent: "flex-end" }}>
          <button type="button" className="btn" onClick={onClose} disabled={busy}>
            취소
          </button>
          <button type="submit" className="btn danger" disabled={busy || !pin.trim()}>
            {busy ? "삭제 중…" : "행사 삭제"}
          </button>
        </div>
      </form>
    </div>
  );
}
