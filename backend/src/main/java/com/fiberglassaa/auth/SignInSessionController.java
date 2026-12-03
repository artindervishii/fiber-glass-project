package com.fiberglassaa.auth;

import com.fiberglassaa.auth.api.SignInSessionResponse;
import com.fiberglassaa.common.api.ApiPaths;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping(ApiPaths.V1 + "/me/sessions")
@Tag(name = "Sessions", description = "My signed-in sessions in the app and the dashboard (Settings > Security). "
        + "No IP address or location is kept.")
public class SignInSessionController {

    private final SignInSessionService sessions;

    SignInSessionController(SignInSessionService sessions) {
        this.sessions = sessions;
    }

    @GetMapping
    @Operation(summary = "List my active sessions", description = "The current session first, then the most "
            + "recently active.")
    public List<SignInSessionResponse> listMySessions() {
        return sessions.listMine();
    }

    @DeleteMapping("/{sessionId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Sign out one of my sessions", description = "It can no longer refresh; its access token "
            + "runs out within minutes. Signing out the current session works like logout. NOT_FOUND for a session "
            + "that is not mine.")
    public void signOutMySession(@PathVariable UUID sessionId) {
        sessions.signOut(sessionId);
    }

    @PostMapping("/revoke-others")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Sign out all my other sessions", description = "Every session except the one making "
            + "this request.")
    public void signOutMyOtherSessions() {
        sessions.signOutOthers();
    }
}
