package edu.eduquest.auth.api;

import static org.springframework.http.HttpStatus.UNAUTHORIZED;

import edu.eduquest.auth.api.Dtos.*;
import edu.eduquest.auth.guest.GuestIdentity;
import edu.eduquest.auth.guest.GuestIdentityRepository;
import edu.eduquest.auth.token.JwtService;
import edu.eduquest.auth.user.UserRepository;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/auth")
public class AuthController {
    private final AuthService auth;
    private final JwtService jwt;
    private final UserRepository users;
    private final GuestIdentityRepository guests;

    public AuthController(AuthService auth, JwtService jwt, UserRepository users, GuestIdentityRepository guests) {
        this.auth = auth;
        this.jwt = jwt;
        this.users = users;
        this.guests = guests;
    }

    /** Invitado sin registro: token con scope "guest" (12 h) válido solo para unirse a partidas. */
    @PostMapping("/guest")
    @ResponseStatus(HttpStatus.CREATED)
    public GuestResponse guest(@Valid @RequestBody GuestRequest req) {
        var g = guests.save(new GuestIdentity(req.displayName().trim()));
        return new GuestResponse(jwt.guestToken(g.getId(), g.getDisplayName()), JwtService.GUEST_TTL.toSeconds(),
            new UserDto(g.getId(), null, g.getDisplayName(), "GUEST"));
    }

    @PostMapping("/register")
    @ResponseStatus(HttpStatus.CREATED)
    public TokenResponse register(@Valid @RequestBody RegisterRequest req) { return auth.register(req); }

    @PostMapping("/login")
    public TokenResponse login(@Valid @RequestBody LoginRequest req) { return auth.login(req); }

    @PostMapping("/refresh")
    public TokenResponse refresh(@Valid @RequestBody RefreshRequest req) { return auth.refresh(req.refreshToken()); }

    @PostMapping("/logout")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void logout(@Valid @RequestBody RefreshRequest req) { auth.logout(req.refreshToken()); }

    @GetMapping("/me")
    public UserDto me(@RequestHeader(value = "Authorization", required = false) String header) {
        var claims = bearer(header);
        if (JwtService.SCOPE_GUEST.equals(claims.get("scope"))) {
            return new UserDto(UUID.fromString(claims.getSubject()), null, claims.get("name", String.class), "GUEST");
        }
        return users.findById(UUID.fromString(claims.getSubject())).map(UserDto::of)
            .orElseThrow(() -> new ResponseStatusException(UNAUTHORIZED, "usuario no existe"));
    }

    private Claims bearer(String header) {
        if (header == null || !header.startsWith("Bearer ")) throw new ResponseStatusException(UNAUTHORIZED, "falta Bearer token");
        try {
            return jwt.parseAccess(header.substring(7));
        } catch (JwtException e) {
            throw new ResponseStatusException(UNAUTHORIZED, "token inválido o expirado");
        }
    }
}
