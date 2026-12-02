package edu.eduquest.auth.token;

import edu.eduquest.auth.user.User;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.Date;
import java.util.UUID;
import javax.crypto.SecretKey;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/** Firma y valida JWT HS256. scope: "access" (usuario), "guest" (invitado); el refresh usa otra clave. */
@Component
public class JwtService {
    public static final String SCOPE_ACCESS = "access";
    public static final String SCOPE_GUEST = "guest";
    public static final Duration ACCESS_TTL = Duration.ofMinutes(15);
    public static final Duration REFRESH_TTL = Duration.ofDays(7);
    public static final Duration GUEST_TTL = Duration.ofHours(12);

    private final SecretKey accessKey;
    private final SecretKey refreshKey;

    public JwtService(@Value("${JWT_SECRET}") String accessSecret, @Value("${JWT_REFRESH_SECRET}") String refreshSecret) {
        // hmacShaKeyFor exige >= 32 bytes: el servicio no arranca con un secreto débil.
        this.accessKey = Keys.hmacShaKeyFor(accessSecret.getBytes(StandardCharsets.UTF_8));
        this.refreshKey = Keys.hmacShaKeyFor(refreshSecret.getBytes(StandardCharsets.UTF_8));
    }

    public String accessToken(User u) {
        return sign(u.getId().toString(), SCOPE_ACCESS, u.getRole().name(), u.getFullName(), u.getEmail(), ACCESS_TTL);
    }

    public String guestToken(UUID guestId, String displayName) {
        return sign(guestId.toString(), SCOPE_GUEST, "GUEST", displayName, null, GUEST_TTL);
    }

    public String refreshToken(UUID jti, UUID userId, Instant expiresAt) {
        return Jwts.builder().id(jti.toString()).subject(userId.toString())
            .issuedAt(new Date()).expiration(Date.from(expiresAt)).signWith(refreshKey).compact();
    }

    /** @throws JwtException si la firma es inválida o el token expiró (ExpiredJwtException). */
    public Claims parseAccess(String token) {
        return Jwts.parser().verifyWith(accessKey).build().parseSignedClaims(token).getPayload();
    }

    public Claims parseRefresh(String token) {
        return Jwts.parser().verifyWith(refreshKey).build().parseSignedClaims(token).getPayload();
    }

    private String sign(String sub, String scope, String role, String name, String email, Duration ttl) {
        var now = Instant.now();
        var b = Jwts.builder().subject(sub).claim("scope", scope).claim("role", role).claim("name", name)
            .issuedAt(Date.from(now)).expiration(Date.from(now.plus(ttl)));
        if (email != null) b.claim("email", email);
        return b.signWith(accessKey).compact();
    }
}
