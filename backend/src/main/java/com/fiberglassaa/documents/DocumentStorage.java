package com.fiberglassaa.documents;

import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.error.ErrorCode;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.security.DigestOutputStream;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.UUID;
import java.util.regex.Pattern;
import org.jspecify.annotations.Nullable;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Keeps document content on the local file system under {@code app.documents.storage-path}
 * (DOCUMENT_STORAGE_PATH), which must be outside any web root. Files get random names; nothing a user
 * supplies is ever part of a path. Content is streamed to disk and never held in memory as a whole.
 * Swap this class for object storage later; callers only see storage keys.
 */
@Component
class DocumentStorage {

    private static final Logger log = LoggerFactory.getLogger(DocumentStorage.class);
    /** Documents live in two-character folders; other modules' files in their area's folder ({@code area/xx/id}). */
    private static final Pattern KEY = Pattern.compile("^(?:[a-z][a-z-]{1,30}/)?[0-9a-f]{2}/[0-9a-f-]{36}$");
    private static final Pattern AREA = Pattern.compile("^[a-z][a-z-]{1,30}$");

    private final Path root;

    DocumentStorage(@Value("${app.documents.storage-path}") String storagePath) {
        this.root = Path.of(storagePath).toAbsolutePath().normalize();
    }

    /** A file written to storage: its key, size in bytes and SHA-256 (hex). */
    record StoredFile(String key, long sizeBytes, String sha256) {
    }

    /**
     * Writes {@code header} followed by the rest of {@code content} to a new file. DOCUMENT_TOO_LARGE when
     * more than {@code maxBytes} arrive (whatever the declared size was); the partial file is removed.
     */
    StoredFile store(byte[] header, InputStream content, long maxBytes) {
        return store(null, header, content, maxBytes);
    }

    /** Like {@link #store(byte[], InputStream, long)}, in the folder of an area (null: documents). */
    StoredFile store(@Nullable String area, byte[] header, InputStream content, long maxBytes) {
        if (area != null && !AREA.matcher(area).matches()) {
            throw new IllegalArgumentException("Malformed storage area");
        }
        UUID id = UUID.randomUUID();
        String name = id.toString();
        String key = (area == null ? "" : area + "/") + name.substring(0, 2) + "/" + name;
        Path target = resolve(key);
        Path partial = target.resolveSibling(name + ".part");
        try {
            Files.createDirectories(target.getParent());
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            long size;
            try (OutputStream out = new DigestOutputStream(Files.newOutputStream(partial), digest)) {
                out.write(header);
                size = header.length + copyLimited(content, out, maxBytes - header.length);
            }
            Files.move(partial, target, StandardCopyOption.ATOMIC_MOVE);
            return new StoredFile(key, size, HexFormat.of().formatHex(digest.digest()));
        } catch (ApiException tooLarge) {
            deleteQuietly(partial);
            throw tooLarge;
        } catch (IOException ex) {
            deleteQuietly(partial);
            throw new UncheckedIOException("Could not store a document", ex);
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 is not available", ex);
        }
    }

    /** The path of a stored file. Fails for a malformed key or a file that is gone. */
    Path existingFile(String key) {
        Path file = resolve(key);
        if (!Files.isRegularFile(file)) {
            log.error("Stored document file is missing (key {})", key);
            throw new ApiException(ErrorCode.INTERNAL_ERROR, "Document content is missing.");
        }
        return file;
    }

    /** Removes a stored file, e.g. when the metadata insert rolled back. */
    void delete(String key) {
        deleteQuietly(resolve(key));
    }

    private Path resolve(String key) {
        if (!KEY.matcher(key).matches()) {
            throw new IllegalArgumentException("Malformed storage key");
        }
        Path file = root.resolve(key).normalize();
        if (!file.startsWith(root)) {
            throw new IllegalArgumentException("Storage key outside the storage root");
        }
        return file;
    }

    private static long copyLimited(InputStream in, OutputStream out, long limit) throws IOException {
        byte[] buffer = new byte[64 * 1024];
        long total = 0;
        int read;
        while ((read = in.read(buffer)) != -1) {
            total += read;
            if (total > limit) {
                throw new ApiException(ErrorCode.DOCUMENT_TOO_LARGE);
            }
            out.write(buffer, 0, read);
        }
        return total;
    }

    private static void deleteQuietly(Path file) {
        try {
            Files.deleteIfExists(file);
        } catch (IOException ex) {
            log.warn("Could not delete a document file: {}", ex.getClass().getSimpleName());
        }
    }
}
