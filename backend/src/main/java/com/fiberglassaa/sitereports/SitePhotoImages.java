package com.fiberglassaa.sitereports;

import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.error.ErrorCode;
import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.geom.AffineTransform;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.util.Iterator;
import javax.imageio.IIOImage;
import javax.imageio.ImageIO;
import javax.imageio.ImageReadParam;
import javax.imageio.ImageReader;
import javax.imageio.ImageWriteParam;
import javax.imageio.ImageWriter;
import javax.imageio.stream.ImageInputStream;
import javax.imageio.stream.ImageOutputStream;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Prepares site photos for storage with the JDK alone: applies the JPEG's EXIF orientation, scales the long side to
 * at most {@value #MAX_EDGE} px and encodes the pixels again, so no metadata (location, camera, time) is kept.
 */
final class SitePhotoImages {

    static final int MAX_EDGE = 2048;
    /** Larger images are refused before decoding, so a small file can't expand into gigabytes of pixels. */
    static final long MAX_PIXELS = 50_000_000L;
    private static final float JPEG_QUALITY = 0.85f;
    private static final int EXIF_ORIENTATION_TAG = 0x0112;
    private static final int TIFF_SHORT = 3;

    private static final Logger log = LoggerFactory.getLogger(SitePhotoImages.class);

    private SitePhotoImages() {
    }

    /** A JPEG or PNG photo, upright, at most {@value #MAX_EDGE} px on the long side, without metadata. */
    static byte[] reencode(byte[] content, boolean jpeg) {
        int orientation = jpeg ? exifOrientation(content) : 1;
        BufferedImage source = decode(content);
        boolean opaque = jpeg || !source.getColorModel().hasAlpha();
        BufferedImage upright = orientAndScale(source, orientation, MAX_EDGE, opaque);
        return jpeg ? writeJpeg(upright) : writePng(upright);
    }

    /**
     * The orientation (1–8) from the JPEG's EXIF block, read from the segments before the image data; 1 when there
     * is none or it can't be read.
     */
    static int exifOrientation(byte[] jpeg) {
        int i = 2;
        while (i + 4 <= jpeg.length) {
            if ((jpeg[i] & 0xFF) != 0xFF) {
                return 1;
            }
            int marker = jpeg[i + 1] & 0xFF;
            if (marker == 0xFF) {
                i++;
                continue;
            }
            if (marker == 0x01 || (marker >= 0xD0 && marker <= 0xD8)) {
                i += 2;
                continue;
            }
            if (marker == 0xDA || marker == 0xD9) {
                return 1;
            }
            int length = u16(jpeg, i + 2, true);
            int end = i + 2 + length;
            if (length < 2 || end > jpeg.length) {
                return 1;
            }
            if (marker == 0xE1 && length >= 16 && isExifHeader(jpeg, i + 4)) {
                int orientation = tiffOrientation(jpeg, i + 10, end);
                if (orientation > 0) {
                    return orientation;
                }
            }
            i = end;
        }
        return 1;
    }

    /**
     * Turns the stored pixels upright for the EXIF orientation and scales them so the long side is at most
     * {@code maxEdge}. Opaque results get a white background (JPEG has no transparency).
     */
    static BufferedImage orientAndScale(BufferedImage source, int orientation, int maxEdge, boolean opaque) {
        int width = source.getWidth();
        int height = source.getHeight();
        boolean turned = orientation >= 5 && orientation <= 8;
        int uprightWidth = turned ? height : width;
        int uprightHeight = turned ? width : height;
        double scale = Math.min(1.0, (double) maxEdge / Math.max(uprightWidth, uprightHeight));
        int targetWidth = Math.max(1, (int) Math.round(uprightWidth * scale));
        int targetHeight = Math.max(1, (int) Math.round(uprightHeight * scale));

        AffineTransform transform = AffineTransform.getScaleInstance((double) targetWidth / uprightWidth,
                (double) targetHeight / uprightHeight);
        transform.concatenate(orientation(orientation, width, height));
        BufferedImage target = new BufferedImage(targetWidth, targetHeight,
                opaque ? BufferedImage.TYPE_INT_RGB : BufferedImage.TYPE_INT_ARGB);
        Graphics2D graphics = target.createGraphics();
        try {
            if (opaque) {
                graphics.setColor(Color.WHITE);
                graphics.fillRect(0, 0, targetWidth, targetHeight);
            }
            graphics.setRenderingHint(RenderingHints.KEY_INTERPOLATION, scale < 1.0
                    ? RenderingHints.VALUE_INTERPOLATION_BICUBIC
                    : RenderingHints.VALUE_INTERPOLATION_NEAREST_NEIGHBOR);
            graphics.setRenderingHint(RenderingHints.KEY_RENDERING, RenderingHints.VALUE_RENDER_QUALITY);
            graphics.drawImage(source, transform, null);
        } finally {
            graphics.dispose();
        }
        return target;
    }

    /** Maps stored pixel coordinates to upright ones (EXIF orientation 2–8; anything else is upright already). */
    private static AffineTransform orientation(int orientation, int width, int height) {
        return switch (orientation) {
            case 2 -> new AffineTransform(-1, 0, 0, 1, width, 0);
            case 3 -> new AffineTransform(-1, 0, 0, -1, width, height);
            case 4 -> new AffineTransform(1, 0, 0, -1, 0, height);
            case 5 -> new AffineTransform(0, 1, 1, 0, 0, 0);
            case 6 -> new AffineTransform(0, 1, -1, 0, height, 0);
            case 7 -> new AffineTransform(0, -1, -1, 0, height, width);
            case 8 -> new AffineTransform(0, -1, 1, 0, 0, width);
            default -> new AffineTransform();
        };
    }

    /**
     * Decodes the first image, skipping its metadata. Images far larger than needed are read with subsampling, which
     * keeps memory low; DOCUMENT_TOO_LARGE above {@link #MAX_PIXELS}, DOCUMENT_TYPE_NOT_ALLOWED when it can't be read.
     */
    private static BufferedImage decode(byte[] content) {
        try (ImageInputStream in = ImageIO.createImageInputStream(new ByteArrayInputStream(content))) {
            Iterator<ImageReader> readers = ImageIO.getImageReaders(in);
            if (!readers.hasNext()) {
                throw unreadable();
            }
            ImageReader reader = readers.next();
            try {
                reader.setInput(in, true, true);
                int width = reader.getWidth(0);
                int height = reader.getHeight(0);
                if ((long) width * height > MAX_PIXELS) {
                    throw new ApiException(ErrorCode.DOCUMENT_TOO_LARGE, "The photo has too many pixels.");
                }
                ImageReadParam param = reader.getDefaultReadParam();
                int step = Math.max(1, Math.max(width, height) / MAX_EDGE);
                if (step > 1) {
                    param.setSourceSubsampling(step, step, 0, 0);
                }
                return reader.read(0, param);
            } finally {
                reader.dispose();
            }
        } catch (IOException ex) {
            log.debug("Photo could not be decoded: {}", ex.getClass().getSimpleName());
            throw unreadable();
        }
    }

    private static byte[] writeJpeg(BufferedImage image) {
        ImageWriter writer = ImageIO.getImageWritersByFormatName("jpeg").next();
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        try (ImageOutputStream out = ImageIO.createImageOutputStream(bytes)) {
            ImageWriteParam param = writer.getDefaultWriteParam();
            param.setCompressionMode(ImageWriteParam.MODE_EXPLICIT);
            param.setCompressionQuality(JPEG_QUALITY);
            writer.setOutput(out);
            writer.write(null, new IIOImage(image, null, null), param);
        } catch (IOException ex) {
            throw new UncheckedIOException("Could not encode a photo", ex);
        } finally {
            writer.dispose();
        }
        return bytes.toByteArray();
    }

    private static byte[] writePng(BufferedImage image) {
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        try {
            ImageIO.write(image, "png", bytes);
        } catch (IOException ex) {
            throw new UncheckedIOException("Could not encode a photo", ex);
        }
        return bytes.toByteArray();
    }

    private static ApiException unreadable() {
        return new ApiException(ErrorCode.DOCUMENT_TYPE_NOT_ALLOWED, "The photo could not be read.");
    }

    private static boolean isExifHeader(byte[] bytes, int at) {
        return bytes[at] == 'E' && bytes[at + 1] == 'x' && bytes[at + 2] == 'i' && bytes[at + 3] == 'f'
                && bytes[at + 4] == 0 && bytes[at + 5] == 0;
    }

    /** The orientation entry of the first IFD of a TIFF block in [start, end); 0 when there is none. */
    private static int tiffOrientation(byte[] bytes, int start, int end) {
        if (start + 8 > end) {
            return 0;
        }
        boolean bigEndian;
        if (bytes[start] == 'M' && bytes[start + 1] == 'M') {
            bigEndian = true;
        } else if (bytes[start] == 'I' && bytes[start + 1] == 'I') {
            bigEndian = false;
        } else {
            return 0;
        }
        if (u16(bytes, start + 2, bigEndian) != 42) {
            return 0;
        }
        long offset = u32(bytes, start + 4, bigEndian);
        if (offset < 8 || offset > end - start - 2) {
            return 0;
        }
        int directory = start + (int) offset;
        int entries = u16(bytes, directory, bigEndian);
        for (int k = 0; k < entries; k++) {
            int entry = directory + 2 + 12 * k;
            if (entry + 12 > end) {
                return 0;
            }
            if (u16(bytes, entry, bigEndian) == EXIF_ORIENTATION_TAG) {
                if (u16(bytes, entry + 2, bigEndian) != TIFF_SHORT) {
                    return 0;
                }
                int value = u16(bytes, entry + 8, bigEndian);
                return value >= 1 && value <= 8 ? value : 0;
            }
        }
        return 0;
    }

    private static int u16(byte[] bytes, int at, boolean bigEndian) {
        int first = bytes[at] & 0xFF;
        int second = bytes[at + 1] & 0xFF;
        return bigEndian ? (first << 8) | second : (second << 8) | first;
    }

    private static long u32(byte[] bytes, int at, boolean bigEndian) {
        long high = u16(bytes, bigEndian ? at : at + 2, bigEndian);
        long low = u16(bytes, bigEndian ? at + 2 : at, bigEndian);
        return (high << 16) | low;
    }
}
