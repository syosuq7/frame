package com.frame.videoeditor;

import static org.junit.Assert.*;

import android.content.ContentUris;
import android.media.MediaExtractor;
import android.media.MediaFormat;
import android.provider.MediaStore.Downloads;
import android.util.Base64;
import androidx.test.core.app.ActivityScenario;
import androidx.test.platform.app.InstrumentationRegistry;
import java.util.HashSet;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import org.junit.Test;

public class ExportTest {
    private String evaluate(ActivityScenario<MainActivity> app, String script) throws Exception {
        var result = new CompletableFuture<String>();
        app.onActivity(activity -> activity.getBridge().getWebView().evaluateJavascript(script, result::complete));
        return result.get(10, TimeUnit.SECONDS);
    }

    private void waitFor(ActivityScenario<MainActivity> app, String condition) throws Exception {
        for (int i = 0; i < 240; i++) {
            if ("true".equals(evaluate(app, condition))) return;
            Thread.sleep(250);
        }
        fail(condition + ": " + evaluate(app, "document.body.innerText"));
    }

    @Test
    public void exportTitleToDownloadsAndImportVideo() throws Exception {
        var context = InstrumentationRegistry.getInstrumentation().getTargetContext();
        var resolver = context.getContentResolver();
        String name = "frame-test-" + System.currentTimeMillis();
        try (var app = ActivityScenario.launch(MainActivity.class)) {
            waitFor(app, "!!document.querySelector('.lane')");
            evaluate(app, "document.querySelector('#projects').click()");
            waitFor(app, "!!document.querySelector('[data-do=new]')");
            evaluate(app, "document.querySelector('[data-do=new]').click()");
            waitFor(app, "!document.querySelector('dialog[open]') && !document.querySelector('.clip')");
            evaluate(app, """
                document.querySelector('[data-do="shelf:Text"]').click();
                document.querySelector('[data-do="title:Title"]').click();
                document.querySelector('#export').click();
                const fields = document.querySelector('#output').elements;
                fields.size.value='144p'; fields.fps.value='15';
                fields.filename.value='%s'; document.querySelector('#output').requestSubmit();
                """.replace("%s", name));
            waitFor(app, "document.querySelector('#toast').textContent.includes('" + name + ".mp4')");
            var collection = Downloads.EXTERNAL_CONTENT_URI;
            try (var rows = resolver.query(collection, new String[]{Downloads._ID},
                    Downloads.DISPLAY_NAME + "=? AND " + Downloads.IS_PENDING + "=0", new String[]{name + ".mp4"}, null)) {
                assertTrue(rows.moveToFirst());
                var uri = ContentUris.withAppendedId(collection, rows.getLong(0));
                var extractor = new MediaExtractor();
                try (var input = resolver.openInputStream(uri)) {
                    extractor.setDataSource(context, uri, null);
                    var types = new HashSet<String>();
                    for (int i = 0; i < extractor.getTrackCount(); i++) {
                        types.add(extractor.getTrackFormat(i).getString(MediaFormat.KEY_MIME));
                        extractor.selectTrack(i);
                        assertTrue(extractor.getSampleSize() > 0);
                        extractor.unselectTrack(i);
                    }
                    assertTrue(types.contains("video/avc") && types.contains("audio/mp4a-latm"));
                    var bytes = new java.io.ByteArrayOutputStream();
                    byte[] chunk = new byte[8192];
                    for (int n; (n = input.read(chunk)) != -1;) bytes.write(chunk, 0, n);
                    String data = Base64.encodeToString(bytes.toByteArray(), Base64.NO_WRAP);
                    evaluate(app, """
                        document.querySelector('[data-do="shelf:Media"]').click();
                        const transfer = new DataTransfer(), picker = document.querySelector('#files');
                        const bytes = Uint8Array.from(atob('%s'), c => c.charCodeAt(0));
                        transfer.items.add(new File([bytes],'roundtrip.mp4',{type:'video/mp4'}));
                        picker.files = transfer.files; picker.dispatchEvent(new Event('change'));
                        """.replace("%s", data));
                    waitFor(app, "!!document.querySelector('.asset [title=\\\"roundtrip.mp4\\\"]')");
                } finally {
                    extractor.release();
                    resolver.delete(uri, null, null);
                }
            }
        }
    }
}
