package com.fiberglassaa.reports;

import com.fiberglassaa.reports.api.ReportFormat;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.UUID;
import org.springframework.stereotype.Component;

/**
 * Generated report files in the storage directory, named by export ID (never by anything a user typed). A file is
 * written under a temporary name and moved into place when complete.
 */
@Component
class ReportStorage {

    private final Path root;

    ReportStorage(ReportProperties properties) {
        this.root = Path.of(properties.storagePath()).toAbsolutePath().normalize();
    }

    Path file(UUID exportId, ReportFormat format) {
        return root.resolve(exportId + "." + ReportCatalog.extension(format));
    }

    /** A fresh temporary file for an export being generated. */
    Path temporary(UUID exportId, ReportFormat format) throws IOException {
        Files.createDirectories(root);
        Path part = root.resolve(exportId + "." + ReportCatalog.extension(format) + ".part");
        Files.deleteIfExists(part);
        return part;
    }

    Path publish(Path temporary, UUID exportId, ReportFormat format) throws IOException {
        return Files.move(temporary, file(exportId, format), StandardCopyOption.REPLACE_EXISTING,
                StandardCopyOption.ATOMIC_MOVE);
    }

    void delete(UUID exportId, ReportFormat format) throws IOException {
        Files.deleteIfExists(file(exportId, format));
        Files.deleteIfExists(root.resolve(exportId + "." + ReportCatalog.extension(format) + ".part"));
    }
}
