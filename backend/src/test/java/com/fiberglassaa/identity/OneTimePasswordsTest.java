package com.fiberglassaa.identity;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

/** One-time passwords stay readable groups of four and are never shorter than the company's minimum. */
class OneTimePasswordsTest {

    private static final String GROUP = "[A-HJ-NP-Za-km-np-z2-9]{4}";

    @Test
    void threeGroupsCoverTheDefaultMinimum() {
        assertThat(OneTimePasswords.generate(8)).hasSize(14).matches(GROUP + "-" + GROUP + "-" + GROUP);
    }

    @Test
    void aLongerMinimumAddsGroups() {
        assertThat(OneTimePasswords.generate(15)).hasSize(19).matches("(" + GROUP + "-){3}" + GROUP);
        for (int minimum = 8; minimum <= 128; minimum++) {
            // Whole groups of four plus a dash: never shorter than asked, at most one group longer.
            assertThat(OneTimePasswords.generate(minimum).length())
                    .isBetween(Math.max(14, minimum), Math.max(14, minimum + 4));
        }
    }
}
