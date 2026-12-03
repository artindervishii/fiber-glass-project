package com.fiberglassaa.auth;

import com.fiberglassaa.auth.api.ClientType;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * When each user's employee app last reached the server: the newest mobile refresh token, issued at sign-in and
 * at every refresh while the app is in use. Tokens are kept until they expire, so contact older than the refresh
 * token lifetime is unknown.
 */
@Service
public class AppContactService {

    private static final int CHUNK = 1000;

    private final RefreshTokenRepository tokens;

    AppContactService(RefreshTokenRepository tokens) {
        this.tokens = tokens;
    }

    /** Last contact per user ID; users without a known contact are absent. */
    @Transactional(readOnly = true)
    public Map<UUID, Instant> lastMobileContact(Collection<UUID> userIds) {
        Map<UUID, Instant> contact = new HashMap<>();
        List<UUID> ids = new ArrayList<>(userIds);
        for (int from = 0; from < ids.size(); from += CHUNK) {
            for (Object[] row : tokens.lastIssuedByUser(ids.subList(from, Math.min(ids.size(), from + CHUNK)),
                    ClientType.MOBILE)) {
                contact.put((UUID) row[0], (Instant) row[1]);
            }
        }
        return contact;
    }
}
