"""Unit test cho Fuzzy Logic Engine (CKA10-15)."""
from fuzzy_engine import evaluate


def test_healthy_plant():
    res = evaluate([], crop_type="OT", air_humidity=65.0)
    assert res.level == 0
    assert not any([res.pump1, res.pump2, res.pump3, res.buzzer, res.fan])


def test_high_humidity_sprouts_turns_on_fan():
    res = evaluate([], crop_type="GIA_DO", air_humidity=88.0)
    assert res.level == 0
    assert res.fan is True


def test_level1_chili_low_insect_triggers_pump1():
    dets = [{"label": "bo_tri", "bbox": [100, 100, 160, 160]}]
    res = evaluate(dets, crop_type="OT", air_humidity=60.0)
    assert res.level == 1
    assert res.pump1 is True
    assert res.pump2 is False
    assert res.buzzer is False


def test_level2_chili_disease_triggers_pump2():
    dets = [{"label": "than_thu", "bbox": [100, 100, 260, 260]}]
    res = evaluate(dets, crop_type="OT", air_humidity=70.0)
    assert res.level == 2
    assert res.pump2 is True
    assert res.pump3 is False


def test_level2_sprouts_mold_triggers_pump3_and_fan():
    dets = [{"label": "nam_moc_trang", "bbox": [50, 50, 250, 250]}]
    res = evaluate(dets, crop_type="GIA_DO", air_humidity=78.0)
    assert res.level == 2
    assert res.pump3 is True
    assert res.fan is True


def test_level3_outbreak_triggers_buzzer():
    dets = [{"label": "rep_muoi", "bbox": [10, 10, 420, 420]} for _ in range(6)]
    res = evaluate(dets, crop_type="OT", air_humidity=70.0)
    assert res.level == 3
    assert res.buzzer is True
    assert res.alert_level == "CRITICAL"
