package vn.xoaykip.rm;

import android.content.Context;
import android.print.PrintAttributes;
import android.print.PrintManager;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Mở hộp in của Android cho trang đang xem. Hộp in có sẵn mục "Lưu dưới dạng PDF". */
@CapacitorPlugin(name = "InTrang")
public class InTrang extends Plugin {

    @PluginMethod
    public void in(PluginCall call) {
        String ten = call.getString("ten", "Xoay Kip");
        getActivity().runOnUiThread(() -> {
            PrintManager may = (PrintManager) getActivity().getSystemService(Context.PRINT_SERVICE);
            PrintAttributes khoA4 = new PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.ISO_A4).build();
            may.print(ten, getBridge().getWebView().createPrintDocumentAdapter(ten), khoA4);
            call.resolve();
        });
    }
}
