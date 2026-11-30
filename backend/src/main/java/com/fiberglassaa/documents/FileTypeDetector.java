package com.fiberglassaa.documents;

import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.Optional;
import java.util.Set;
import org.jspecify.annotations.Nullable;

/**
 * Recognises the allowed upload types from their first bytes, whatever the client claims:
 * JPEG, PNG, PDF and HEIC/HEIF (ISO base media file with a HEIF brand).
 */
final class FileTypeDetector {

    static final String JPEG = "image/jpeg";
    static final String PNG = "image/png";
    static final String HEIC = "image/heic";
    static final String PDF = "application/pdf";

    /** Bytes needed to decide. */
    static final int HEADER_BYTES = 12;

    private static final byte[] JPEG_MAGIC = {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF};
    private static final byte[] PNG_MAGIC = {(byte) 0x89, 'P', 'N', 'G', '\r', '\n', 0x1A, '\n'};
    private static final byte[] PDF_MAGIC = {'%', 'P', 'D', 'F', '-'};
    private static final Set<String> HEIF_BRANDS =
            Set.of("heic", "heix", "hevc", "hevx", "heim", "heis", "hevm", "hevs", "mif1", "msf1");

    /** Content types a client may declare for an upload; anything else is refused before reading. */
    private static final Set<String> ACCEPTED_DECLARED_TYPES = Set.of(JPEG, "image/jpg", "image/pjpeg", PNG, HEIC,
            "image/heif", "image/heic-sequence", "image/heif-sequence", PDF, "application/octet-stream");

    private FileTypeDetector() {
    }

    /** The content type the header proves, or empty for anything not allowed. */
    static Optional<String> detect(byte[] header) {
        if (startsWith(header, JPEG_MAGIC)) {
            return Optional.of(JPEG);
        }
        if (startsWith(header, PNG_MAGIC)) {
            return Optional.of(PNG);
        }
        if (startsWith(header, PDF_MAGIC)) {
            return Optional.of(PDF);
        }
        if (header.length >= 12 && "ftyp".equals(ascii(header, 4)) && HEIF_BRANDS.contains(ascii(header, 8))) {
            return Optional.of(HEIC);
        }
        return Optional.empty();
    }

    /** Whether the client's declared type is acceptable at all (absent counts as acceptable). */
    static boolean acceptableDeclaredType(@Nullable String declared) {
        if (declared == null || declared.isBlank()) {
            return true;
        }
        String base = declared.split(";", 2)[0].strip().toLowerCase(java.util.Locale.ROOT);
        return ACCEPTED_DECLARED_TYPES.contains(base);
    }

    private static boolean startsWith(byte[] data, byte[] prefix) {
        return data.length >= prefix.length && Arrays.equals(data, 0, prefix.length, prefix, 0, prefix.length);
    }

    private static String ascii(byte[] data, int offset) {
        return new String(data, offset, 4, StandardCharsets.ISO_8859_1);
    }
}
