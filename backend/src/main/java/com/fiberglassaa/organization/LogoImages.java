package com.fiberglassaa.organization;

import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.error.ErrorCode;
import com.fiberglassaa.common.error.FieldErrorCode;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.Arrays;
import java.util.Iterator;
import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.stream.ImageInputStream;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Checks an uploaded company logo: PNG or JPEG by its content (never SVG, which can carry scripts), at most 1 MB,
 * at least 256 and at most 2048 pixels on each side. The size is read from the header before the image is
 * decoded, so a small file that claims a huge image is refused without decoding it; then the whole image must
 * decode.
 */
final class LogoImages {

    private static final Logger log = LoggerFactory.getLogger(LogoImages.class);

    static final int MAX_BYTES = 1024 * 1024;
    static final int MIN_SIDE = 256;
    static final int MAX_SIDE = 2048;

    private static final byte[] PNG = {(byte) 0x89, 'P', 'N', 'G', '\r', '\n', 0x1A, '\n'};
    private static final byte[] JPEG = {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF};

    record Checked(byte[] content, String contentType, int width, int height) {
    }

    private LogoImages() {
    }

    static Checked check(byte[] content) {
        if (content.length > MAX_BYTES) {
            throw new ApiException(ErrorCode.DOCUMENT_TOO_LARGE);
        }
        String contentType = startsWith(content, PNG) ? "image/png" : startsWith(content, JPEG) ? "image/jpeg" : null;
        if (contentType == null) {
            throw new ApiException(ErrorCode.DOCUMENT_TYPE_NOT_ALLOWED, "The logo is not a PNG or JPEG image.");
        }
        int[] size = size(content, contentType);
        if (Math.min(size[0], size[1]) < MIN_SIDE) {
            throw ApiException.invalidField("file", FieldErrorCode.TOO_SMALL);
        }
        if (Math.max(size[0], size[1]) > MAX_SIDE) {
            throw ApiException.invalidField("file", FieldErrorCode.TOO_LARGE);
        }
        requireDecodable(content);
        return new Checked(content.clone(), contentType, size[0], size[1]);
    }

    /** Width and height from the image header, without decoding the pixels. */
    private static int[] size(byte[] content, String contentType) {
        Iterator<ImageReader> readers = ImageIO.getImageReadersByMIMEType(contentType);
        if (!readers.hasNext()) {
            throw unreadable();
        }
        ImageReader reader = readers.next();
        try (ImageInputStream input = ImageIO.createImageInputStream(new ByteArrayInputStream(content))) {
            reader.setInput(input, true, true);
            return new int[] {reader.getWidth(0), reader.getHeight(0)};
        } catch (IOException | RuntimeException ex) {
            log.debug("Logo header unreadable: {}", ex.getClass().getSimpleName());
            throw unreadable();
        } finally {
            reader.dispose();
        }
    }

    private static void requireDecodable(byte[] content) {
        BufferedImage image;
        try {
            image = ImageIO.read(new ByteArrayInputStream(content));
        } catch (IOException | RuntimeException ex) {
            log.debug("Logo image unreadable: {}", ex.getClass().getSimpleName());
            throw unreadable();
        }
        if (image == null) {
            throw unreadable();
        }
    }

    private static ApiException unreadable() {
        return new ApiException(ErrorCode.DOCUMENT_TYPE_NOT_ALLOWED, "The logo image cannot be read.");
    }

    private static boolean startsWith(byte[] content, byte[] prefix) {
        return content.length >= prefix.length && Arrays.equals(content, 0, prefix.length, prefix, 0, prefix.length);
    }
}
