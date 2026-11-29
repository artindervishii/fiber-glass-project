package com.fiberglassaa.common.security;

import java.util.Locale;

/** How far a scoped permission reaches. A wider scope includes the narrower ones. */
public enum Scope {
    /** Only the caller's own employee record. */
    SELF,
    /** Members of the teams the caller supervises. */
    TEAM,
    /** Every employee. */
    ALL;

    String suffix() {
        return name().toLowerCase(Locale.ROOT);
    }
}
