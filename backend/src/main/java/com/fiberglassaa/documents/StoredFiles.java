package com.fiberglassaa.documents;

import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.error.ErrorCode;
import com.fiberglassaa.common.error.FieldErrorCode;
import com.fiberglassaa.documents.DocumentStorage.StoredFile;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.file.Path;
import java.util.Arrays;
import java.util.Set;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.multipart.MultipartFile;

/**
 * Files that other modules keep their own records for (safety briefing PDFs, site report photos). They go to
 * document storage, outside any web root, with the same checks as documents: the type is decided by the first bytes
 * and the size limit is enforced while streaming. Each {@link Area} has its own folder, so these files are never
 * personal documents; the owning module serves them only through its own endpoints and checks access there.
 * Nothing about the content or the client's file name is logged.
 */
@Service
public class StoredFiles {

    public static final String PDF = FileTypeDetector.PDF;
    public static final String JPEG = FileTypeDetector.JPEG;
    public static final String PNG = FileTypeDetector.PNG;
    public static final String HEIC = FileTypeDetector.HEIC;

    /** Where a module's files live in document storage. */
    public enum Area {
        BRIEFING_ATTACHMENTS("briefings"),
        SITE_PHOTOS("site-photos");

        private final String folder;

        Area(String folder) {
            this.folder = folder;
        }
    }

    /** A stored file: its storage key, the cleaned file name, the detected type, size and SHA-256 (hex). */
    public record StoredUpload(String storageKey, String fileName, String contentType, long sizeBytes, String sha256) {
    }

    private final DocumentStorage storage;
    private final long maxBytes;

    StoredFiles(DocumentStorage storage, @Value("${app.documents.max-upload-bytes:10485760}") long maxBytes) {
        this.storage = storage;
        this.maxBytes = maxBytes;
    }

    /** The largest file accepted, in bytes (10 MB unless configured). */
    public long maxBytes() {
        return maxBytes;
    }

    /**
     * Stores an upload whose content is one of {@code allowedTypes}. VALIDATION_FAILED (file REQUIRED) for an empty
     * upload, DOCUMENT_TOO_LARGE above the limit, DOCUMENT_TYPE_NOT_ALLOWED for any other content. Inside a
     * transaction the file is removed again if it rolls back.
     */
    public StoredUpload store(MultipartFile file, Area area, Set<String> allowedTypes) {
        String contentType = check(file, allowedTypes);
        StoredFile stored;
        try (InputStream in = file.getInputStream()) {
            byte[] header = in.readNBytes(FileTypeDetector.HEADER_BYTES);
            stored = storage.store(area.folder, header, in, maxBytes);
        } catch (IOException ex) {
            throw new UncheckedIOException("Could not read an upload", ex);
        }
        removeOnRollback(stored.key());
        return new StoredUpload(stored.key(), DocumentFileNames.safe(file.getOriginalFilename(), contentType),
                contentType, stored.sizeBytes(), stored.sha256());
    }

    /**
     * The type an upload's content proves, without storing it: for callers that transform the content first (such
     * as re-encoding a photo). Same errors as {@link #store(MultipartFile, Area, Set)}.
     */
    public String check(MultipartFile file, Set<String> allowedTypes) {
        if (file.isEmpty()) {
            throw ApiException.invalidField("file", FieldErrorCode.REQUIRED);
        }
        if (file.getSize() > maxBytes) {
            throw new ApiException(ErrorCode.DOCUMENT_TOO_LARGE);
        }
        if (!FileTypeDetector.acceptableDeclaredType(file.getContentType())) {
            throw new ApiException(ErrorCode.DOCUMENT_TYPE_NOT_ALLOWED, "Declared content type is not allowed.");
        }
        try (InputStream in = file.getInputStream()) {
            return detect(in.readNBytes(FileTypeDetector.HEADER_BYTES), allowedTypes);
        } catch (IOException ex) {
            throw new UncheckedIOException("Could not read an upload", ex);
        }
    }

    /**
     * Stores content the caller produced (e.g. a re-encoded photo), after checking that it is still one of the
     * allowed types. Removed again if the surrounding transaction rolls back.
     */
    public StoredUpload storeBytes(byte[] content, String fileName, Area area, Set<String> allowedTypes) {
        byte[] header = Arrays.copyOf(content, Math.min(content.length, FileTypeDetector.HEADER_BYTES));
        String contentType = detect(header, allowedTypes);
        StoredFile stored = storage.store(area.folder, header,
                new ByteArrayInputStream(content, header.length, content.length - header.length), maxBytes);
        removeOnRollback(stored.key());
        return new StoredUpload(stored.key(), DocumentFileNames.safe(fileName, contentType), contentType,
                stored.sizeBytes(), stored.sha256());
    }

    /** The file of a stored key (INTERNAL_ERROR when it is gone). */
    public Path open(String storageKey) {
        return storage.existingFile(storageKey);
    }

    /** Removes a stored file once the surrounding transaction commits (right away outside one). */
    public void deleteAfterCommit(String storageKey) {
        if (!TransactionSynchronizationManager.isSynchronizationActive()) {
            storage.delete(storageKey);
            return;
        }
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                storage.delete(storageKey);
            }
        });
    }

    private static String detect(byte[] header, Set<String> allowedTypes) {
        String contentType = FileTypeDetector.detect(header).orElseThrow(StoredFiles::typeNotAllowed);
        if (!allowedTypes.contains(contentType)) {
            throw typeNotAllowed();
        }
        return contentType;
    }

    private void removeOnRollback(String key) {
        if (!TransactionSynchronizationManager.isSynchronizationActive()) {
            return;
        }
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCompletion(int status) {
                if (status != STATUS_COMMITTED) {
                    storage.delete(key);
                }
            }
        });
    }

    private static ApiException typeNotAllowed() {
        return new ApiException(ErrorCode.DOCUMENT_TYPE_NOT_ALLOWED, "The file content is not an allowed type.");
    }
}
