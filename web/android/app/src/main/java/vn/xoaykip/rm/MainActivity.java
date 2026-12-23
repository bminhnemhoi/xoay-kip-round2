package vn.xoaykip.rm;

import android.os.Bundle;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    /** Đóng hộp đang mở, nếu có. Trả về true khi đã đóng một hộp. */
    private static final String DONG_HOP =
        "(()=>{const d=[...document.querySelectorAll('dialog[open]')].pop();if(!d)return false;d.close();return true})()";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(InTrang.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        // Nút back của máy: đóng hộp, rồi lùi một màn. Ở màn đầu thì thu app xuống, giữ nguyên việc đang làm.
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView web = getBridge().getWebView();
                web.evaluateJavascript(DONG_HOP, daDong -> {
                    if ("true".equals(daDong)) return;
                    if (web.canGoBack()) web.goBack();
                    else moveTaskToBack(true);
                });
            }
        });
    }
}
