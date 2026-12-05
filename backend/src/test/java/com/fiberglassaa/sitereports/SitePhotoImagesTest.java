package com.fiberglassaa.sitereports;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.fiberglassaa.common.error.ApiException;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.Test;

class SitePhotoImagesTest {

    private static final int RED = 0xFF0000;
    private static final int GREEN = 0x00FF00;
    private static final int BLUE = 0x0000FF;
    private static final int WHITE = 0xFFFFFF;

    /** 3×2 pixels: red top-left, green top-right, blue bottom-left, the rest white. */
    private static BufferedImage corners() {
        BufferedImage image = new BufferedImage(3, 2, BufferedImage.TYPE_INT_RGB);
        for (int x = 0; x < 3; x++) {
            for (int y = 0; y < 2; y++) {
                image.setRGB(x, y, WHITE);
            }
        }
        image.setRGB(0, 0, RED);
        image.setRGB(2, 0, GREEN);
        image.setRGB(0, 1, BLUE);
        return image;
    }

    private static int rgb(BufferedImage image, int x, int y) {
        return image.getRGB(x, y) & 0xFFFFFF;
    }

    @Test
    void orientationSixTurnsThePhotoClockwise() {
        BufferedImage upright = SitePhotoImages.orientAndScale(corners(), 6, 2048, true);

        assertThat(upright.getWidth()).isEqualTo(2);
        assertThat(upright.getHeight()).isEqualTo(3);
        // The stored top row becomes the right column, read top to bottom.
        assertThat(rgb(upright, 1, 0)).isEqualTo(RED);
        assertThat(rgb(upright, 1, 2)).isEqualTo(GREEN);
        assertThat(rgb(upright, 0, 0)).isEqualTo(BLUE);
    }

    @Test
    void orientationsEightAndThreeTurnTheOtherWayAndUpsideDown() {
        BufferedImage eight = SitePhotoImages.orientAndScale(corners(), 8, 2048, true);
        assertThat(eight.getWidth()).isEqualTo(2);
        assertThat(rgb(eight, 0, 2)).isEqualTo(RED);
        assertThat(rgb(eight, 0, 0)).isEqualTo(GREEN);
        assertThat(rgb(eight, 1, 2)).isEqualTo(BLUE);

        BufferedImage three = SitePhotoImages.orientAndScale(corners(), 3, 2048, true);
        assertThat(three.getWidth()).isEqualTo(3);
        assertThat(rgb(three, 2, 1)).isEqualTo(RED);
        assertThat(rgb(three, 0, 1)).isEqualTo(GREEN);
        assertThat(rgb(three, 2, 0)).isEqualTo(BLUE);
    }

    @Test
    void theLongSideIsScaledToTheLimitKeepingTheProportions() {
        BufferedImage wide = new BufferedImage(3000, 1000, BufferedImage.TYPE_INT_RGB);

        BufferedImage scaled = SitePhotoImages.orientAndScale(wide, 1, 2048, true);
        assertThat(scaled.getWidth()).isEqualTo(2048);
        assertThat(scaled.getHeight()).isEqualTo(683);

        BufferedImage small = SitePhotoImages.orientAndScale(corners(), 1, 2048, true);
        assertThat(small.getWidth()).isEqualTo(3);
    }

    @Test
    void theOrientationIsReadFromBigAndLittleEndianExif() throws IOException {
        byte[] plain = jpeg(new BufferedImage(8, 4, BufferedImage.TYPE_INT_RGB));
        assertThat(SitePhotoImages.exifOrientation(plain)).isEqualTo(1);
        assertThat(SitePhotoImages.exifOrientation(withExif(plain, 6, ByteOrder.BIG_ENDIAN))).isEqualTo(6);
        assertThat(SitePhotoImages.exifOrientation(withExif(plain, 8, ByteOrder.LITTLE_ENDIAN))).isEqualTo(8);
        // A broken block is ignored rather than trusted.
        byte[] broken = withExif(plain, 6, ByteOrder.BIG_ENDIAN);
        broken[12] = 'X';
        assertThat(SitePhotoImages.exifOrientation(broken)).isEqualTo(1);
    }

    @Test
    void reencodingDropsTheMetadataAndKeepsTheUprightPicture() throws IOException {
        byte[] original = withExif(jpeg(new BufferedImage(300, 100, BufferedImage.TYPE_INT_RGB)), 6,
                ByteOrder.BIG_ENDIAN);
        assertThat(new String(original, StandardCharsets.ISO_8859_1)).contains("Exif", "GPS 51.3612N 12.3634E");

        byte[] stored = SitePhotoImages.reencode(original, true);

        String text = new String(stored, StandardCharsets.ISO_8859_1);
        assertThat(text).doesNotContain("Exif").doesNotContain("GPS");
        BufferedImage image = ImageIO.read(new ByteArrayInputStream(stored));
        assertThat(image.getWidth()).isEqualTo(100);
        assertThat(image.getHeight()).isEqualTo(300);
    }

    @Test
    void aLargeGeotaggedRotatedPhotoIsStoredUprightWithinTheLimit() throws IOException {
        BufferedImage landscape = new BufferedImage(4000, 1000, BufferedImage.TYPE_INT_RGB);
        landscape.setRGB(0, 0, RED);
        byte[] original = withExif(jpeg(landscape), 6, ByteOrder.LITTLE_ENDIAN);

        byte[] stored = SitePhotoImages.reencode(original, true);

        assertThat(new String(stored, StandardCharsets.ISO_8859_1)).doesNotContain("Exif").doesNotContain("GPS");
        BufferedImage image = ImageIO.read(new ByteArrayInputStream(stored));
        // Turned clockwise to 1000×4000, then scaled to 2048 on the long side.
        assertThat(image.getWidth()).isEqualTo(512);
        assertThat(image.getHeight()).isEqualTo(2048);
    }

    @Test
    void aPngStaysAPngAndIsNeverEnlarged() throws IOException {
        ByteArrayOutputStream png = new ByteArrayOutputStream();
        ImageIO.write(corners(), "png", png);

        byte[] stored = SitePhotoImages.reencode(png.toByteArray(), false);

        assertThat(stored).startsWith(new byte[] {(byte) 0x89, 'P', 'N', 'G'});
        BufferedImage image = ImageIO.read(new ByteArrayInputStream(stored));
        assertThat(image.getWidth()).isEqualTo(3);
        assertThat(image.getHeight()).isEqualTo(2);
        assertThat(rgb(image, 0, 0)).isEqualTo(RED);
    }

    @Test
    void somethingThatIsNotAnImageIsRefused() {
        byte[] notAnImage = {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0, 0, 4, 1, 2, 3, 4, 5};

        assertThatThrownBy(() -> SitePhotoImages.reencode(notAnImage, true))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("could not be read");
    }

    static byte[] jpeg(BufferedImage image) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        ImageIO.write(image, "jpeg", out);
        return out.toByteArray();
    }

    /**
     * Inserts an APP1 Exif block right after the start marker: one IFD entry with the orientation, followed by text
     * standing in for GPS data.
     */
    static byte[] withExif(byte[] jpeg, int orientation, ByteOrder order) {
        byte[] gps = "GPS 51.3612N 12.3634E".getBytes(StandardCharsets.US_ASCII);
        ByteBuffer tiff = ByteBuffer.allocate(8 + 2 + 12 + 4 + gps.length).order(order);
        tiff.put(order == ByteOrder.BIG_ENDIAN ? new byte[] {'M', 'M'} : new byte[] {'I', 'I'});
        tiff.putShort((short) 42).putInt(8);
        tiff.putShort((short) 1);
        tiff.putShort((short) 0x0112).putShort((short) 3).putInt(1).putShort((short) orientation).putShort((short) 0);
        tiff.putInt(0);
        tiff.put(gps);
        byte[] header = "Exif\0\0".getBytes(StandardCharsets.US_ASCII);
        int length = 2 + header.length + tiff.capacity();
        ByteBuffer result = ByteBuffer.allocate(jpeg.length + 2 + length);
        result.put(jpeg, 0, 2);
        result.put((byte) 0xFF).put((byte) 0xE1).putShort((short) length);
        result.put(header).put(tiff.array());
        result.put(jpeg, 2, jpeg.length - 2);
        return result.array();
    }
}
