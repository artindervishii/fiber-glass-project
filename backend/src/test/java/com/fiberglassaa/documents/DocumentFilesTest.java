package com.fiberglassaa.documents;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.error.ErrorCode;
import com.fiberglassaa.documents.DocumentStorage.StoredFile;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

/** Type detection, file name cleaning and the streaming storage, without Spring. */
class DocumentFilesTest {

    @TempDir
    Path root;

    @Test
    void detectsAllowedTypesFromTheirFirstBytes() {
        assertThat(FileTypeDetector.detect(bytes(0xFF, 0xD8, 0xFF, 0xE0, 0, 0x10, 'J', 'F', 'I', 'F', 0, 1)))
                .contains("image/jpeg");
        assertThat(FileTypeDetector.detect(bytes(0x89, 'P', 'N', 'G', '\r', '\n', 0x1A, '\n', 0, 0, 0, 0x0D)))
                .contains("image/png");
        assertThat(FileTypeDetector.detect("%PDF-1.7\n%âãÏÓ".getBytes(StandardCharsets.ISO_8859_1)))
                .contains("application/pdf");
        assertThat(FileTypeDetector.detect(bytes(0, 0, 0, 0x18, 'f', 't', 'y', 'p', 'h', 'e', 'i', 'c')))
                .contains("image/heic");
        assertThat(FileTypeDetector.detect(bytes(0, 0, 0, 0x18, 'f', 't', 'y', 'p', 'm', 'i', 'f', '1')))
                .contains("image/heic");
    }

    @Test
    void refusesEverythingElse() {
        assertThat(FileTypeDetector.detect("<!DOCTYPE html><script>".getBytes(StandardCharsets.US_ASCII))).isEmpty();
        assertThat(FileTypeDetector.detect(bytes('M', 'Z', 0x90, 0, 3, 0, 0, 0, 4, 0, 0, 0))).isEmpty();
        assertThat(FileTypeDetector.detect(bytes(0, 0, 0, 0x18, 'f', 't', 'y', 'p', 'i', 's', 'o', 'm'))).isEmpty();
        assertThat(FileTypeDetector.detect(bytes('P', 'K', 3, 4))).isEmpty();
        assertThat(FileTypeDetector.detect(new byte[0])).isEmpty();
    }

    @Test
    void declaredTypesOutsideTheAllowListAreRefused() {
        assertThat(FileTypeDetector.acceptableDeclaredType(null)).isTrue();
        assertThat(FileTypeDetector.acceptableDeclaredType("application/octet-stream")).isTrue();
        assertThat(FileTypeDetector.acceptableDeclaredType("IMAGE/JPEG; charset=binary")).isTrue();
        assertThat(FileTypeDetector.acceptableDeclaredType("text/html")).isFalse();
        assertThat(FileTypeDetector.acceptableDeclaredType("image/svg+xml")).isFalse();
    }

    @Test
    void fileNamesLoseDirectoriesAndDangerousCharacters() {
        assertThat(DocumentFileNames.safe("../../etc/passwd", "application/pdf")).isEqualTo("passwd");
        assertThat(DocumentFileNames.safe("C:\\Users\\arben\\cert\"ificate;.pdf", "application/pdf"))
                .isEqualTo("certificate.pdf");
        assertThat(DocumentFileNames.safe("bad\r\nname.jpg", "image/jpeg")).isEqualTo("badname.jpg");
        assertThat(DocumentFileNames.safe("...", "image/png")).isEqualTo("document.png");
        assertThat(DocumentFileNames.safe(null, "image/heic")).isEqualTo("document.heic");
        assertThat(DocumentFileNames.safe("Krankmeldung_ärztlich.pdf", "application/pdf"))
                .isEqualTo("Krankmeldung_ärztlich.pdf");
        assertThat(DocumentFileNames.safe("a".repeat(400) + ".pdf", "application/pdf")).hasSize(255);
    }

    @Test
    void storesUnderARandomNameWithChecksum() throws Exception {
        DocumentStorage storage = new DocumentStorage(root.toString());
        byte[] content = "%PDF-1.7 certificate body".getBytes(StandardCharsets.US_ASCII);

        StoredFile stored = storage.store(java.util.Arrays.copyOf(content, 12),
                new ByteArrayInputStream(content, 12, content.length - 12), 1_000);

        assertThat(stored.key()).matches("^[0-9a-f]{2}/[0-9a-f-]{36}$");
        assertThat(stored.sizeBytes()).isEqualTo(content.length);
        assertThat(stored.sha256()).isEqualTo(HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(content)));
        assertThat(Files.readAllBytes(storage.existingFile(stored.key()))).isEqualTo(content);
        assertThat(storage.existingFile(stored.key())).startsWith(root);

        storage.delete(stored.key());
        assertThatThrownBy(() -> storage.existingFile(stored.key())).isInstanceOf(ApiException.class);
    }

    @Test
    void streamLongerThanTheLimitIsRefusedAndLeavesNoFile() throws IOException {
        DocumentStorage storage = new DocumentStorage(root.toString());
        byte[] header = "%PDF-1.7 xxx".getBytes(StandardCharsets.US_ASCII);

        assertThatThrownBy(() -> storage.store(header, new ByteArrayInputStream(new byte[2_000]), 1_000))
                .isInstanceOfSatisfying(ApiException.class,
                        ex -> assertThat(ex.code()).isEqualTo(ErrorCode.DOCUMENT_TOO_LARGE));
        try (Stream<Path> files = Files.walk(root)) {
            assertThat(files.filter(Files::isRegularFile)).isEmpty();
        }
    }

    @Test
    void malformedKeysNeverReachTheFileSystem() {
        DocumentStorage storage = new DocumentStorage(root.toString());

        assertThatThrownBy(() -> storage.existingFile("../../../etc/passwd")).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> storage.delete("ab/../../x")).isInstanceOf(IllegalArgumentException.class);
    }

    private static byte[] bytes(int... values) {
        byte[] result = new byte[values.length];
        for (int i = 0; i < values.length; i++) {
            result[i] = (byte) values[i];
        }
        return result;
    }
}
