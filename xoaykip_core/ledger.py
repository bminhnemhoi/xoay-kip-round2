"""Sổ phép tính: mỗi con số đưa ra ngoài đều có mã, công thức và nguồn.

Đề Topic 1, mục 6.4: "Every figure in a recommendation is traceable to the input
data or calculation behind it." Lớp LLM chỉ được nhắc tới số qua mã ``{calc:<id>}``;
lớp kiểm chặn mọi số không có trong sổ.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any


@dataclass(frozen=True)
class Source:
    """Một dòng dữ liệu gốc: bảng, khóa và cột đã đọc."""

    table: str
    key: str
    column: str

    def __str__(self) -> str:
        return f"{self.table}[{self.key}].{self.column}"


@dataclass(frozen=True)
class Calc:
    id: str
    value: Any
    unit: str
    formula: str
    inputs: tuple[str, ...] = ()  # mã của các phép tính đầu vào
    sources: tuple[Source, ...] = ()  # dòng dữ liệu gốc


@dataclass
class Ledger:
    """Tập phép tính của một hồ sơ. Mã phải duy nhất trong sổ."""

    sme_id: str
    entries: dict[str, Calc] = field(default_factory=dict)

    def record(self, id: str, value: Any, unit: str, formula: str,
               inputs: tuple[str, ...] = (), sources: tuple[Source, ...] = ()) -> Calc:
        if id in self.entries:
            raise ValueError(f"Mã phép tính bị trùng: {id}")
        missing = [i for i in inputs if i not in self.entries]
        if missing:
            raise ValueError(f"{id} dùng mã chưa có trong sổ: {missing}")
        calc = Calc(id, value, unit, formula, tuple(inputs), tuple(sources))
        self.entries[id] = calc
        return calc

    def get(self, id: str) -> Calc:
        return self.entries[id]

    def put(self, id: str, value: Any, unit: str, formula: str,
            inputs: tuple[str, ...] = (), sources: tuple[Source, ...] = ()) -> str:
        """Như ``record`` nhưng trả về mã, để gắn ngay vào ``ma_phep_tinh`` của khối JSON."""
        self.record(id, value, unit, formula, inputs, sources)
        return id

    def ensure(self, id: str, value: Any, unit: str, formula: str,
               inputs: tuple[str, ...] = (), sources: tuple[Source, ...] = ()) -> str:
        """Ghi nếu chưa có; đã có thì giá trị phải trùng (một con số, một nguồn)."""
        if id in self.entries:
            if self.entries[id].value != value:
                raise ValueError(f"{id} đã ghi {self.entries[id].value!r}, nay ghi {value!r}")
            return id
        return self.put(id, value, unit, formula, inputs, sources)

    def to_dict(self, id: str) -> dict:
        """Dạng JSON của một phép tính, theo hợp đồng ``GET /ho-so/{sme_id}/phep-tinh/{ma}``."""
        c = self.entries[id]
        return {"ma": c.id, "gia_tri": c.value, "don_vi": c.unit, "cong_thuc": c.formula,
                "dau_vao": list(c.inputs), "nguon": [str(s) for s in c.sources]}

    def explain(self, id: str, depth: int = 0) -> list[str]:
        """Truy ngược một con số về dữ liệu gốc, dạng các dòng có thụt lề."""
        c = self.entries[id]
        pad = "  " * depth
        lines = [f"{pad}{c.id} = {c.value} {c.unit}  ← {c.formula}"]
        for s in c.sources:
            lines.append(f"{pad}  nguồn: {s}")
        for i in c.inputs:
            lines.extend(self.explain(i, depth + 1))
        return lines
