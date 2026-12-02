"""Script test Camera USB HD va chup anh thu thap dataset (CKA10-3 & CKA10-8).
Phim tat:
  - SPACE: Luu anh vao datasets/raw/
  - Q / ESC: Thoat
"""
import os
import time
import cv2

SAVE_DIR = os.path.join("datasets", "raw")
os.makedirs(SAVE_DIR, exist_ok=True)


def main(cam_index: int = 0) -> None:
    cap = cv2.VideoCapture(cam_index)
    cap.set(cv2.CAP_PROP_FRAME_WIDTH, 640)
    cap.set(cv2.CAP_PROP_FRAME_HEIGHT, 640)
    if not cap.isOpened():
        raise RuntimeError(f"Khong mo duoc camera index={cam_index}")

    prev_time = time.time()
    saved_count = 0
    print("[INFO] Nhan SPACE de luu anh, nhan Q hoac ESC de thoat.")

    while True:
        ok, frame = cap.read()
        if not ok:
            print("[WARN] Mat khung hinh tu camera.")
            break

        now = time.time()
        fps = 1.0 / max(now - prev_time, 1e-6)
        prev_time = now

        preview = frame.copy()
        cv2.putText(preview, f"FPS: {fps:.1f} | Saved: {saved_count}", (10, 30),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.8, (0, 255, 0), 2)
        cv2.imshow("CKA10 Camera Preview", preview)

        key = cv2.waitKey(1) & 0xFF
        if key == ord(" "):
            filename = f"sample_{int(time.time() * 1000)}.jpg"
            out_path = os.path.join(SAVE_DIR, filename)
            cv2.imwrite(out_path, frame)
            saved_count += 1
            print(f"[SAVED] {out_path}")
        elif key in (ord("q"), 27):
            break

    cap.release()
    cv2.destroyAllWindows()


if __name__ == "__main__":
    main()
