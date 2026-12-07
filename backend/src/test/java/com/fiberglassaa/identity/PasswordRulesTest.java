package com.fiberglassaa.identity;

import static org.assertj.core.api.Assertions.assertThat;

import com.fiberglassaa.common.error.FieldErrorCode;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

class PasswordRulesTest {

    private static final PasswordRules.Personal ANNA = new PasswordRules.Personal("FG-1042",
            "anna.weber@example.test", "Anna", "Weber");

    private static Optional<FieldErrorCode> check(String password) {
        return PasswordRules.check(password, 12, ANNA);
    }

    @ParameterizedTest
    @ValueSource(strings = {"lantern-quarry-58", "Kaffee mit Milch am Mast", "zgjedh një fjalë të gjatë",
            "Glasfaserkabel verlegen in Leipzig", "tram 7 to the depot at dawn"})
    void ordinaryPassphrasesPass(String password) {
        assertThat(check(password)).isEmpty();
    }

    @Test
    void theLengthCountsCharactersAndTheCompanyMinimumApplies() {
        assertThat(PasswordRules.check("lantern-quar", 12, ANNA)).isEmpty();
        assertThat(PasswordRules.check("lantern-qua", 12, ANNA)).contains(FieldErrorCode.TOO_SHORT);
        assertThat(PasswordRules.check("lantern-qua", 8, ANNA)).isEmpty();
        // Twelve characters of two bytes each are still twelve characters.
        assertThat(PasswordRules.check("äöüßéèàçñøåë", 12, PasswordRules.Personal.NONE)).isEmpty();
    }

    @Test
    void passwordsBCryptWouldCutOffAreTooLong() {
        assertThat(check("a".repeat(30) + "-lantern-quarry-" + "b".repeat(19))).contains(FieldErrorCode.TOO_LONG);
        assertThat(check("lantern quarry " + "x7".repeat(24) + "z")).isEmpty();
        // 40 characters, but 120 bytes of UTF-8: BCrypt only reads 72 bytes, so it is refused rather than cut.
        assertThat(check("€".repeat(40))).contains(FieldErrorCode.TOO_LONG);
        assertThat(check("Glasfaser" + "€".repeat(22))).contains(FieldErrorCode.TOO_LONG);
    }

    @ParameterizedTest
    @ValueSource(strings = {"password1234", "Passwort2026!", "P@ssw0rd2026", "!!Sommer2026!!", "qwertzuiop12",
            "123456789012", "abcdefghijkl", "aaaaaaaaaaaa", "abababababab", "fiberglass-aa", "Fiberglass2026",
            "fjalekalimi1", "asdfghjkl-12", "lkjhgfdsa-12", "098765432109", "7890123456",
            "iloveyou2026", "Willkommen123"})
    void easilyGuessedPasswordsAreInvalid(String password) {
        assertThat(PasswordRules.check(password, 10, PasswordRules.Personal.NONE)).contains(FieldErrorCode.INVALID);
    }

    @ParameterizedTest
    @ValueSource(strings = {"FG-1042-lantern", "fg1042-lantern!", "anna.weber-lantern", "lantern-WEBER-7",
            "Änna-lantern-quarry"})
    void theAccountHoldersOwnNameNumberOrEmailAreInvalid(String password) {
        assertThat(check(password)).contains(FieldErrorCode.INVALID);
    }

    @Test
    void shortNamesAreNotLookedFor() {
        PasswordRules.Personal li = new PasswordRules.Personal("FG-7", "li@example.test", "Li", "Ng");
        assertThat(PasswordRules.check("lantern-quarry-li-ng", 12, li)).isEmpty();
    }
}
