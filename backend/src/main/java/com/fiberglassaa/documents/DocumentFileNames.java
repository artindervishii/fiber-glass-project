package com.fiberglassaa.documents;

import org.jspecify.annotations.Nullable;

/**
 * Cleans the file name a client sends so it is safe to store and to put in a Content-Disposition header:
 * no directories, no control or quoting characters, at most 255 characters. It is display metadata only.
 */
final class DocumentFileNames {

    static final int MAX_LENGTH = 255;

    private DocumentFileNames() {
    }

    static String safe(@Nullable String original, String contentType) {
        String name = original == null ? "" : original;
        int slash = Math.max(name.lastIndexOf('/'), name.lastIndexOf('\\'));
        name = name.substring(slash + 1);
        StringBuilder cleaned = new StringBuilder();
        name.codePoints()
                .filter(cp -> !Character.isISOControl(cp) && "\"<>:|?*;%".indexOf(cp) < 0
                        && Character.getType(cp) != Character.FORMAT)
                .forEach(cleaned::appendCodePoint);
        String result = cleaned.toString().strip();
        while (result.startsWith(".")) {
            result = result.substring(1);
        }
        if (result.isBlank()) {
            result = "document" + extension(contentType);
        }
        if (result.length() > MAX_LENGTH) {
            int end = MAX_LENGTH;
            if (Character.isLowSurrogate(result.charAt(end))) {
                end--;
            }
            result = result.substring(0, end);
        }
        return result;
    }

    private static String extension(String contentType) {
        return switch (contentType) {
            case FileTypeDetector.JPEG -> ".jpg";
            case FileTypeDetector.PNG -> ".png";
            case FileTypeDetector.HEIC -> ".heic";
            case FileTypeDetector.PDF -> ".pdf";
            default -> "";
        };
    }
}
