package com.fiberglassaa.sitereports;

import com.fiberglassaa.documents.StoredFiles;
import com.fiberglassaa.documents.StoredFiles.StoredUpload;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Path;
import java.util.Set;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;

/**
 * Site photo files in the document storage ({@code site-photos/}). JPEG and PNG are re-encoded upright, scaled and
 * without metadata ({@link SitePhotoImages}); HEIC is stored as uploaded (the app removes its location first).
 */
@Component
class SitePhotos {

    private static final Set<String> ALLOWED = Set.of(StoredFiles.JPEG, StoredFiles.PNG, StoredFiles.HEIC);

    private final StoredFiles files;

    SitePhotos(StoredFiles files) {
        this.files = files;
    }

    /** Checks and stores an upload; removed again if the transaction rolls back. */
    StoredUpload store(MultipartFile file) {
        String type = files.check(file, ALLOWED);
        if (StoredFiles.HEIC.equals(type)) {
            return files.store(file, StoredFiles.Area.SITE_PHOTOS, Set.of(StoredFiles.HEIC));
        }
        byte[] content;
        try {
            content = file.getBytes();
        } catch (IOException ex) {
            throw new UncheckedIOException("Could not read an upload", ex);
        }
        byte[] encoded = SitePhotoImages.reencode(content, StoredFiles.JPEG.equals(type));
        return files.storeBytes(encoded, "photo", StoredFiles.Area.SITE_PHOTOS, Set.of(type));
    }

    Path open(SiteReportPhoto photo) {
        return files.open(photo.getStorageKey());
    }

    void deleteAfterCommit(SiteReportPhoto photo) {
        files.deleteAfterCommit(photo.getStorageKey());
    }
}
