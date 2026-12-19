"""F1: đặt kết quả luật tham chiếu và kết quả Xoay Kịp cạnh nhau, chỉ ra khác ở đâu, vì sao,
chênh bao nhiêu tiền. Giám khảo đối chiếu được từng dòng với docs/recommendation-logic.md.
"""
from __future__ import annotations

from dataclasses import dataclass

from .clock import DEFAULT_CLOCK, THAM_CHIEU, Clock
from .data import Dataset
from .deadline import channel_clocks
from .drawdown import plan as drawdown_plan
from .gate import CIC_FROM, evaluate as gate
from .reference import CO_CAU_LO, decide


@dataclass(frozen=True)
class Row:
    item: str
    reference: str
    xoay_kip: str
    why: str
    delta_vnd: int | None = None


def _m(x: int | None) -> str:
    return "—" if x is None else f"{x / 1e6:,.1f} triệu".replace(",", "X").replace(".", ",").replace("X", ".")


def compare(ds: Dataset, sme_id: str, clock: Clock = DEFAULT_CLOCK, cic_from: int = CIC_FROM) -> list[Row]:
    ref = decide(ds, sme_id, clock=THAM_CHIEU)
    rows = [Row("Mã quyết định tham chiếu", ref.code, ref.code,
                "giữ nguyên mã của luật tham chiếu để đối chiếu; khác biệt nằm ở các dòng dưới")]
    if ref.need == 0:
        return rows
    g = gate(ds, sme_id, cic_from=cic_from)
    if g.advise_against:
        on = "; ".join(s.name for s in g.signals if s.on)
        base = "không nên vay (lỗ cơ cấu)" if ref.code == CO_CAU_LO else "vay"
        rows.append(Row("Có nên vay không", base, f"không nên vay ({g.count}/5 tín hiệu)", on))
    if ref.choice is None:
        return rows
    o = ref.choice
    dd = drawdown_plan(ds, sme_id)
    j = dd.just_in_time.choice
    if j and dd.saving:
        rows.append(Row("Ngày bắt đầu tính lãi", f"{o.start:%d/%m} (ngày giải ngân)",
                        f"{j.start:%d/%m} (tuần số dư xuống dưới mức an toàn)",
                        "rút vốn đúng ngày cần tiền, không trả lãi cho những ngày tiền nằm yên", dd.saving))
        rows.append(Row("Chi phí vốn", _m(o.cost), _m(j.cost), "cùng sản phẩm, cùng số tiền, ít ngày dùng vốn hơn",
                        dd.saving))
    if clock.name != THAM_CHIEU.name:
        mine = next((c for c in channel_clocks(ds, sme_id, clock) if c.product == o.product), None)
        if mine and mine.deadline and o.timely and not mine.timely:
            rows.append(Row("Kịp ngày chi", "kịp (đếm ngày lịch)",
                            f"trễ {mine.days_short} ngày ({mine.clock_label.lower()})",
                            f"hồ sơ thiếu {mine.missing_docs} giấy (+{mine.doc_delay_days} ngày bổ sung); "
                            f"cần xin nhà cung cấp giãn ít nhất "
                            f"{mine.days_short} ngày hoặc đổi kênh"))
    return rows
