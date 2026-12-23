"""Người quản trị đặt lại mật khẩu cho một RM. Chạy trong ``xoay-kip/``, cùng ``XOAYKIP_APP_DB`` với máy chủ:

    python -X utf8 -m scripts.dat_lai_mat_khau ten@nganhang.vn

In ra mật khẩu tạm và thoát mọi phiên của tài khoản đó.
"""
import secrets
import sys

from api.routes_tai_khoan import bam_mat_khau
from api.store import get_store


def dat_lai(email: str) -> str:
    st = get_store()
    tk = st.tai_khoan_theo_email(email.strip().lower())
    if tk is None:
        raise SystemExit(f"Không có tài khoản {email}.")
    moi = secrets.token_urlsafe(9)
    with st.giao_dich():
        st.doi_tai_khoan(tk["id"], bam=bam_mat_khau(moi))
        st.xoa_phien_khac(tk["id"], "")
    return moi


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    print("Mật khẩu tạm:", dat_lai(sys.argv[1]))
