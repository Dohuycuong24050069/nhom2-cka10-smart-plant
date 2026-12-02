"""Bo suy luan mo (Fuzzy Logic Engine) 3 cap do cho de tai CK-A10 (CKA10-15)."""
from dataclasses import dataclass
from typing import Iterable

INSECT_CLASSES = {"bo_tri", "rep_muoi", "bo_phan_trang", "sau_khoang"}
DISEASE_CLASSES = {"than_thu", "dom_la_vi_khuan", "nam_moc_trang", "thoi_nhun"}


@dataclass
class FuzzyDecision:
    level: int              # 0: Binh thuong, 1: Xit duoi, 2: Phun thuoc, 3: Bao dong do
    pest_density: float     # 0..100 (%)
    pump1: bool             # Bom 1: Xit nuoc duoi con trung (GPIO4/6/5)
    pump2: bool             # Bom 2: Thuoc sinh hoc cay ot (GPIO10)
    pump3: bool             # Bom 3: Nano bac cay gia do (GPIO11)
    fan: bool               # Quat DC hong kho/doi luu (GPIO17/16/15)
    buzzer: bool            # Coi bao dong (GPIO12)
    alert_level: str        # NORMAL / INFO / WARNING / CRITICAL
    reason: str


def _trapmf(x: float, a: float, b: float, c: float, d: float) -> float:
    if x <= a or x >= d:
        return 0.0
    if b <= x <= c:
        return 1.0
    if a < x < b:
        return (x - a) / max(b - a, 1e-6)
    return (d - x) / max(d - c, 1e-6)


def compute_pest_density(detections: Iterable[dict], frame_area: int = 640 * 640) -> float:
    """Uoc luong mat do sau benh (%) tu danh sach bounding-box YOLO."""
    dets = list(detections)
    if not dets:
        return 0.0
    total_box_area = 0.0
    for det in dets:
        x1, y1, x2, y2 = det["bbox"]
        total_box_area += max(0.0, (x2 - x1) * (y2 - y1))
    area_ratio = min(100.0, (total_box_area / max(frame_area, 1)) * 250.0)
    count_score = min(100.0, len(dets) * 12.5)
    return round(min(100.0, max(area_ratio, count_score)), 2)


def evaluate(
    detections: Iterable[dict],
    crop_type: str,
    air_humidity: float,
    temp_c: float = 28.0,
    soil_moisture: float = 60.0,
) -> FuzzyDecision:
    """Danh gia muc do dich hai bang Fuzzy Logic va tra ve lenh dieu khien."""
    dets = list(detections)
    crop = crop_type.upper()
    density = compute_pest_density(dets)

    has_insect = any(d.get("label") in INSECT_CLASSES for d in dets)
    has_disease = any(d.get("label") in DISEASE_CLASSES for d in dets)

    # Bac thanh vien mo (Fuzzy membership degrees)
    mu_low = _trapmf(density, 0, 0, 15, 35)
    mu_med = _trapmf(density, 20, 38, 58, 70)
    mu_high = _trapmf(density, 65, 70, 100, 100)
    fan_needed = air_humidity >= 85.0 or (crop == "GIA_DO" and air_humidity >= 80.0)

    if not dets or density < 10.0:
        return FuzzyDecision(
            level=0, pest_density=density,
            pump1=False, pump2=False, pump3=False,
            fan=fan_needed, buzzer=False,
            alert_level="NORMAL",
            reason="Cay khoe manh; bat quat neu do am cao."
        )

    # Cap 3: Bung phat dich hai nguy hiem (>= 70%)
    if density >= 70.0 or mu_high >= 0.5:
        return FuzzyDecision(
            level=3, pest_density=density,
            pump1=False,
            pump2=(crop == "OT"),
            pump3=(crop == "GIA_DO"),
            fan=True,
            buzzer=True,
            alert_level="CRITICAL",
            reason=f"Bung phat dich hai muc nguy hiem ({density}% >= 70%). Bat Buzzer + Canh bao do."
        )

    # Cap 1: Con trung dau mat do thap -> Xit nuoc rua troi bang Bom 1
    if has_insect and not has_disease and density < 35.0 and mu_low >= mu_med:
        return FuzzyDecision(
            level=1, pest_density=density,
            pump1=True, pump2=False, pump3=False,
            fan=fan_needed, buzzer=False,
            alert_level="INFO",
            reason=f"Con trung mat do thap ({density}%). Kich hoat Bom 1 xit nuoc xua duoi."
        )

    # Cap 2: Benh nam/vi khuan hoac sau benh muc vua -> Phun thuoc sinh hoc (Bom 2/Bom 3)
    return FuzzyDecision(
        level=2, pest_density=density,
        pump1=False,
        pump2=(crop == "OT"),
        pump3=(crop == "GIA_DO"),
        fan=(fan_needed or crop == "GIA_DO"),
        buzzer=False,
        alert_level="WARNING",
        reason=f"Phat hien benh/sau muc vua ({density}%). Kich hoat {'Bom 2 (Ot)' if crop == 'OT' else 'Bom 3 (Gia do)'}."
    )
