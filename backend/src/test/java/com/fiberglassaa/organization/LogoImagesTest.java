package com.fiberglassaa.organization;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.fiberglassaa.common.error.ApiException;
import com.fiberglassaa.common.error.ErrorCode;
import com.fiberglassaa.common.error.FieldErrorCode;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.Test;

/** Only small enough PNG and JPEG images that really decode are accepted as the company logo. */
class LogoImagesTest {

    @Test
    void pngAndJpegAreRecognisedByTheirContent() throws IOException {
        LogoImages.Checked png = LogoImages.check(image("png", 512, 256));
        assertThat(png.contentType()).isEqualTo("image/png");
        assertThat(png.width()).isEqualTo(512);
        assertThat(png.height()).isEqualTo(256);

        LogoImages.Checked jpeg = LogoImages.check(image("jpeg", 256, 2048));
        assertThat(jpeg.contentType()).isEqualTo("image/jpeg");
        assertThat(jpeg.height()).isEqualTo(2048);
    }

    @Test
    void svgAndOtherFormatsAreRefused() throws IOException {
        byte[] svg = "<svg xmlns=\"http://www.w3.org/2000/svg\"><script>alert(1)</script></svg>"
                .getBytes(StandardCharsets.UTF_8);
        assertRefused(svg, ErrorCode.DOCUMENT_TYPE_NOT_ALLOWED);
        assertRefused(image("gif", 300, 300), ErrorCode.DOCUMENT_TYPE_NOT_ALLOWED);
    }

    @Test
    void aFileThatOnlyStartsLikeAnImageIsRefused() throws IOException {
        byte[] png = image("png", 300, 300);
        // A valid header with the pixel data cut off.
        assertRefused(Arrays.copyOf(png, 40), ErrorCode.DOCUMENT_TYPE_NOT_ALLOWED);
        byte[] fake = Arrays.copyOf(new byte[] {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF}, 200);
        assertRefused(fake, ErrorCode.DOCUMENT_TYPE_NOT_ALLOWED);
    }

    @Test
    void sidesMustBeBetween256And2048Pixels() throws IOException {
        assertThatThrownBy(() -> LogoImages.check(image("png", 255, 600)))
                .isInstanceOfSatisfying(ApiException.class, ex -> {
                    assertThat(ex.code()).isEqualTo(ErrorCode.VALIDATION_FAILED);
                    assertThat(ex.fieldErrors()).singleElement()
                            .satisfies(error -> assertThat(error.code()).isEqualTo(FieldErrorCode.TOO_SMALL));
                });
        assertThatThrownBy(() -> LogoImages.check(image("png", 2049, 300)))
                .isInstanceOfSatisfying(ApiException.class, ex -> assertThat(ex.fieldErrors()).singleElement()
                        .satisfies(error -> assertThat(error.code()).isEqualTo(FieldErrorCode.TOO_LARGE)));
    }

    @Test
    void filesOverOneMegabyteAreRefusedBeforeTheyAreRead() {
        byte[] big = new byte[LogoImages.MAX_BYTES + 1];
        System.arraycopy(new byte[] {(byte) 0x89, 'P', 'N', 'G', '\r', '\n', 0x1A, '\n'}, 0, big, 0, 8);
        assertRefused(big, ErrorCode.DOCUMENT_TOO_LARGE);
    }

    private static void assertRefused(byte[] content, ErrorCode code) {
        assertThatThrownBy(() -> LogoImages.check(content))
                .isInstanceOfSatisfying(ApiException.class, ex -> assertThat(ex.code()).isEqualTo(code));
    }

    static byte[] image(String format, int width, int height) throws IOException {
        BufferedImage image = new BufferedImage(width, height, BufferedImage.TYPE_INT_RGB);
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        assertThat(ImageIO.write(image, format, out)).isTrue();
        return out.toByteArray();
    }
}
