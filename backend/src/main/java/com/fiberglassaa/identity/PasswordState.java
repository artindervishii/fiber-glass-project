package com.fiberglassaa.identity;

/** What the stored password of an account is. */
public enum PasswordState {
    /** The person chose it. */
    SET,
    /** An administrator issued it: it must be changed at the next sign-in and expires. */
    TEMPORARY,
    /** A random value nobody knows: the account waits for its activation link. */
    UNSET
}
