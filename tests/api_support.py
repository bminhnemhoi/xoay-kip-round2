"""Cô lập dữ liệu trạng thái và bộ nhớ đệm khi kiểm API thật (T022, T028)."""

import os
import unittest
from contextlib import closing
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

try:
    from fastapi.testclient import TestClient
except ImportError as exc:
    raise unittest.SkipTest("Cần cài requirements.txt để kiểm API") from exc

from api import deps, routes_plan, store
from api.main import app
from xoaykip_core.data import Dataset

CONSENT = {"dung_du_lieu": True, "tra_cuu_cic": True}


class ApiCase(unittest.TestCase):
    def setUp(self) -> None:
        self.directory = self.enterContext(TemporaryDirectory())
        directory = Path(self.directory)
        self.enterContext(
            patch.dict(os.environ, {store.ENV_PATH: str(directory / "app.db"), "XOAYKIP_DANG_NHAP": "tat"})
        )
        self.enterContext(patch.object(store, "_store", None))
        self.enterContext(patch.object(deps, "_ds", None))
        for name in ("_plans", "_by_hash", "_curves"):
            self.enterContext(patch.object(routes_plan, name, {}))
        self.client = self.enterContext(TestClient(app))

    def load_dataset(self) -> None:
        try:
            ds = Dataset()
        except FileNotFoundError as exc:
            self.skipTest(str(exc))
        self.enterContext(closing(ds.con))
        deps._ds = ds

    def consent(self, path: str) -> None:
        response = self.client.post(f"{path}/dong-y", json=CONSENT)
        self.assertEqual(response.status_code, 200)
        self.assertIs(response.json()["mo_ke_hoach"], True)
