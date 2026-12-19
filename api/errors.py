"""Dạng lỗi chung: {"ma": ..., "thong_bao": ...} (contracts/api.md)."""


class ApiError(Exception):
    def __init__(self, status: int, ma: str, thong_bao: str, **them):
        super().__init__(thong_bao)
        self.status, self.body = status, {"ma": ma, "thong_bao": thong_bao, **them}
