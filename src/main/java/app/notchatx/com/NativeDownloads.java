package app.notchatx.com;

import android.app.Activity;
import android.content.Intent;
import android.util.Base64;
import org.json.JSONObject;
import java.io.BufferedOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.util.Collections;
import java.util.HashSet;
import java.util.Set;
import java.util.function.Consumer;

/** Bounded chunks keep a complete backup out of the JavaScript bridge string. */
final class NativeDownloads {
    private static final long MAX_BYTES = 64L * 1024 * 1024 + 68;
    private static final int CHUNK_BYTES = 192 * 1024;
    private static final Set<String> ACTIVE = Collections.synchronizedSet(new HashSet<>());
    private final Activity activity;
    private final int request;
    private final Consumer<String> event;
    private final File directory;
    private Pending pending;
    private static final class Pending {
        String id, name;
        File file;
        OutputStream stream;
        long expected, written;
        int sequence;
        boolean ready, selecting, writing;
    }
    NativeDownloads(Activity activity, int request, Consumer<String> event) {
        this.activity = activity; this.request = request; this.event = event;
        directory = new File(activity.getCacheDir(), "notchat-downloads");
        File[] stale = directory.listFiles();
        if (stale != null) for (File file : stale) {
            if (file.getName().startsWith("save-") && file.getName().endsWith(".tmp") && !ACTIVE.contains(file.getAbsolutePath())) file.delete();
        }
    }
    synchronized boolean busy() { return pending != null; }
    synchronized boolean isSelecting() { return pending != null && pending.selecting; }
    synchronized String begin(String name, int size, String token) {
        if (pending != null) return "Завершите предыдущее сохранение";
        if (token == null || !token.matches("[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}") || size < 0 || size > MAX_BYTES) return "Размер файла превышает предел копии";
        if (name == null || name.trim().isEmpty() || name.length() > 255) return "Проверьте имя файла";
        Pending value = new Pending();
        try {
            if (!directory.isDirectory() && !directory.mkdirs()) throw new IOException("Cannot create temporary directory");
            if (directory.getUsableSpace() < size + 1024L * 1024) throw new IOException("Not enough free space");
            value.file = File.createTempFile("save-", ".tmp", directory);
            ACTIVE.add(value.file.getAbsolutePath());
            value.stream = new BufferedOutputStream(new FileOutputStream(value.file), 256 * 1024);
            value.id = token; value.expected = size;
            value.name = name.replaceAll("[\\\\/\\p{Cntrl}]", "_");
            pending = value; return "ok";
        } catch (IOException error) {
            discard(value); return "Недостаточно места или не удалось подготовить файл";
        }
    }
    synchronized String append(String token, int sequence, String base64) {
        Pending value = pending;
        if (value == null || !value.id.equals(token) || value.ready) return "Передача файла уже завершена";
        if (sequence != value.sequence || base64 == null || base64.length() > CHUNK_BYTES / 3 * 4) return abort(value, "Нарушен порядок передачи файла");
        try {
            byte[] bytes = Base64.decode(base64, Base64.NO_WRAP);
            if (bytes.length == 0 || bytes.length > CHUNK_BYTES || value.written + bytes.length > value.expected ||
                !Base64.encodeToString(bytes, Base64.NO_WRAP).equals(base64)) return abort(value, "Не удалось прочитать часть файла");
            value.stream.write(bytes); value.written += bytes.length; value.sequence++;
            return "ok";
        } catch (IOException | IllegalArgumentException error) { return abort(value, "Не удалось подготовить файл"); }
    }
    synchronized String finish(String token) {
        Pending value = pending;
        if (value == null || !value.id.equals(token) || value.ready) return "Передача файла уже завершена";
        if (value.written != value.expected) return abort(value, "Файл передан не полностью");
        try { value.stream.close(); value.stream = null; }
        catch (IOException error) { return abort(value, "Не удалось подготовить файл"); }
        value.ready = true;
        activity.runOnUiThread(() -> {
            synchronized (NativeDownloads.this) {
                if (pending != value || activity.isDestroyed()) return;
                try {
                    value.selecting = true;
                    Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                        .setType("application/octet-stream").putExtra(Intent.EXTRA_TITLE, value.name);
                    activity.startActivityForResult(intent, request);
                } catch (RuntimeException error) { abort(value, "Не удалось открыть сохранение файла"); }
            }
        });
        return "ok";
    }
    synchronized void cancel(String token) {
        Pending value = pending;
        if (value == null || !value.id.equals(token) || value.writing) return;
        pending = null; discard(value); emit(value.id, "cancelled", "");
        if (value.selecting) activity.runOnUiThread(() -> { try { activity.finishActivity(request); } catch (RuntimeException ignored) {} });
    }
    synchronized boolean result(int result, Intent data) {
        Pending value = pending;
        if (value == null || !value.selecting || value.writing) return false;
        if (result != Activity.RESULT_OK || data == null || data.getData() == null) {
            pending = null; discard(value); emit(value.id, "cancelled", ""); return true;
        }
        value.writing = true;
        new Thread(() -> {
            String status = "saved", message = "";
            try (FileInputStream input = new FileInputStream(value.file);
                 OutputStream target = activity.getContentResolver().openOutputStream(data.getData(), "wt")) {
                if (target == null) throw new IOException("No output stream");
                byte[] buffer = new byte[64 * 1024]; int count; long total = 0;
                while ((count = input.read(buffer)) != -1) { target.write(buffer, 0, count); total += count; }
                if (total != value.expected) throw new IOException("Incomplete file");
                target.flush();
            } catch (IOException | RuntimeException error) { status = "error"; message = "Не удалось сохранить файл"; }
            synchronized (NativeDownloads.this) { if (pending == value) pending = null; discard(value); }
            emit(value.id, status, message);
        }, "NotChat save").start();
        return true;
    }
    synchronized void destroy() {
        if (pending != null && !pending.writing) { Pending value = pending; pending = null; discard(value); }
    }
    private String abort(Pending value, String message) {
        if (pending == value) pending = null;
        discard(value); emit(value.id, "error", message); return message;
    }
    private void discard(Pending value) {
        if (value.stream != null) try { value.stream.close(); } catch (IOException ignored) {}
        value.stream = null;
        if (value.file != null) { value.file.delete(); ACTIVE.remove(value.file.getAbsolutePath()); }
    }
    private void emit(String id, String status, String message) {
        if (id == null) return;
        String json = "{\"id\":" + JSONObject.quote(id) + ",\"status\":" + JSONObject.quote(status) + ",\"message\":" + JSONObject.quote(message) + "}";
        activity.runOnUiThread(() -> { if (!activity.isDestroyed()) event.accept(json); });
    }
}
