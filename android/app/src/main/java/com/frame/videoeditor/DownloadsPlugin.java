package com.frame.videoeditor;

import android.content.ContentValues;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.MediaStore.Downloads;
import android.util.Base64;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.FileOutputStream;
import java.io.IOException;

@CapacitorPlugin(name = "FrameDownloads")
public class DownloadsPlugin extends Plugin {
    private Uri pending;
    private FileOutputStream stream;

    @PluginMethod
    public synchronized void begin(PluginCall call) {
        if (pending != null) {
            call.reject("An export is already running.");
            return;
        }
        ContentValues values = new ContentValues();
        values.put(Downloads.DISPLAY_NAME, call.getString("name"));
        values.put(Downloads.MIME_TYPE, call.getString("mime"));
        values.put(Downloads.IS_PENDING, 1);
        try {
            var resolver = getContext().getContentResolver();
            pending = resolver.insert(Downloads.EXTERNAL_CONTENT_URI, values);
            if (pending == null) throw new IOException("Cannot create download");
            var file = resolver.openFileDescriptor(pending, "rw");
            if (file == null) throw new IOException("Cannot open download");
            stream = new ParcelFileDescriptor.AutoCloseOutputStream(file);
            call.resolve();
        } catch (Exception e) {
            discard();
            call.reject("Cannot create video in Downloads.", e);
        }
    }

    @PluginMethod
    public synchronized void write(PluginCall call) {
        try {
            // MP4 finalization rewrites headers at earlier offsets.
            stream.getChannel().position(call.getData().getLong("position"));
            stream.write(Base64.decode(call.getString("data"), Base64.DEFAULT));
            call.resolve();
        } catch (Exception e) {
            call.reject("Cannot write video. Check available storage.", e);
        }
    }

    @PluginMethod
    public synchronized void publish(PluginCall call) {
        try {
            stream.close();
            ContentValues values = new ContentValues();
            values.put(Downloads.IS_PENDING, 0);
            if (getContext().getContentResolver().update(pending, values, null, null) != 1)
                throw new IOException("Missing download");
            pending = null;
            stream = null;
            call.resolve();
        } catch (Exception e) {
            call.reject("Cannot publish video in Downloads.", e);
        }
    }

    private synchronized void discard() {
        try {
            if (stream != null) stream.close();
        } catch (IOException ignored) {
            // The incomplete download still needs deleting.
        }
        stream = null;
        if (pending != null) getContext().getContentResolver().delete(pending, null, null);
        pending = null;
    }

    @PluginMethod
    public void abort(PluginCall call) {
        discard();
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() {
        discard();
    }
}
