package edu.eduquest.auth.api;

import static org.springframework.http.HttpStatus.CONFLICT;
import static org.springframework.http.HttpStatus.UNAUTHORIZED;

import edu.eduquest.auth.api.Dtos.*;
import edu.eduquest.auth.token.JwtService;
import edu.eduquest.auth.token.RefreshToken;
import edu.eduquest.auth.token.RefreshTokenRepository;
import edu.eduquest.auth.user.User;
import edu.eduquest.auth.user.UserRepository;
import io.jsonwebtoken.JwtException;
import java.time.Instant;
import java.util.Locale;
import java.util.UUID;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class AuthService {
    private final UserRepository users;
    private final RefreshTokenRepository refreshTokens;
    private final JwtService jwt;
    private final BCryptPasswordEncoder encoder = new BCryptPasswordEncoder();

    public AuthService(UserRepository users, RefreshTokenRepository refreshTokens, JwtService jwt) {
        this.users = users;
        this.refreshTokens = refreshTokens;
        this.jwt = jwt;
    }

    @Transactional
    public TokenResponse register(RegisterRequest req) {
        var email = req.email().trim().toLowerCase(Locale.ROOT);
        if (users.existsByEmail(email)) throw new ResponseStatusException(CONFLICT, "email ya registrado");
        var role = req.role() == null ? User.Role.STUDENT : req.role();
        return issue(users.save(new User(email, encoder.encode(req.password()), req.fullName().trim(), role)));
    }

    @Transactional
    public TokenResponse login(LoginRequest req) {
        var user = users.findByEmail(req.email().trim().toLowerCase(Locale.ROOT))
            .filter(u -> encoder.matches(req.password(), u.getPasswordHash()))
            .orElseThrow(() -> new ResponseStatusException(UNAUTHORIZED, "credenciales inválidas"));
        return issue(user);
    }

    /** Rotación: el refresh usado se revoca y se emite un par nuevo; reusar uno revocado da 401. */
    @Transactional
    public TokenResponse refresh(String refreshToken) {
        var stored = findStored(refreshToken);
        if (!stored.isUsable()) throw new ResponseStatusException(UNAUTHORIZED, "refresh token revocado o expirado");
        stored.revoke();
        var user = users.findById(stored.getUserId())
            .orElseThrow(() -> new ResponseStatusException(UNAUTHORIZED, "usuario no existe"));
        return issue(user);
    }

    @Transactional
    public void logout(String refreshToken) {
        findStored(refreshToken).revoke();
    }

    private RefreshToken findStored(String token) {
        try {
            var jti = UUID.fromString(jwt.parseRefresh(token).getId());
            return refreshTokens.findById(jti)
                .orElseThrow(() -> new ResponseStatusException(UNAUTHORIZED, "refresh token desconocido"));
        } catch (JwtException | IllegalArgumentException e) {
            throw new ResponseStatusException(UNAUTHORIZED, "refresh token inválido");
        }
    }

    private TokenResponse issue(User u) {
        var expires = Instant.now().plus(JwtService.REFRESH_TTL);
        var stored = refreshTokens.save(new RefreshToken(UUID.randomUUID(), u.getId(), expires));
        return new TokenResponse(jwt.accessToken(u), jwt.refreshToken(stored.getId(), u.getId(), expires),
            JwtService.ACCESS_TTL.toSeconds(), UserDto.of(u));
    }
}
