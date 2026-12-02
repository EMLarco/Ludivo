package edu.eduquest.auth.grpc;

import edu.eduquest.auth.guest.GuestIdentityRepository;
import edu.eduquest.auth.token.JwtService;
import edu.eduquest.auth.user.UserRepository;
import edu.eduquest.auth.v1.AuthServiceGrpc;
import edu.eduquest.auth.v1.GetUserRequest;
import edu.eduquest.auth.v1.Role;
import edu.eduquest.auth.v1.User;
import edu.eduquest.auth.v1.UserResponse;
import edu.eduquest.auth.v1.ValidateTokenRequest;
import edu.eduquest.auth.v1.ValidateTokenResponse;
import io.grpc.Status;
import io.grpc.stub.StreamObserver;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.ExpiredJwtException;
import io.jsonwebtoken.JwtException;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Component;

/** Lo usan game-service y question-service para validar tokens sin conocer el secreto JWT. */
@Component
public class AuthGrpcService extends AuthServiceGrpc.AuthServiceImplBase {
    private final JwtService jwt;
    private final UserRepository users;
    private final GuestIdentityRepository guests;

    public AuthGrpcService(JwtService jwt, UserRepository users, GuestIdentityRepository guests) {
        this.jwt = jwt;
        this.users = users;
        this.guests = guests;
    }

    @Override
    public void validateToken(ValidateTokenRequest req, StreamObserver<ValidateTokenResponse> out) {
        out.onNext(validate(req.getToken(), req.getExpectedScope()));
        out.onCompleted();
    }

    ValidateTokenResponse validate(String token, String expectedScope) {
        Claims c;
        try {
            c = jwt.parseAccess(token);
        } catch (ExpiredJwtException e) {
            return error("TOKEN_EXPIRED", "token expirado");
        } catch (JwtException | IllegalArgumentException e) {
            return error("TOKEN_INVALID", "token inválido");
        }
        var scope = c.get("scope", String.class);
        if (!expectedScope.isEmpty() && !expectedScope.equals(scope)) {
            return error("SCOPE_MISMATCH", "se esperaba scope '" + expectedScope + "' y llegó '" + scope + "'");
        }
        var user = User.newBuilder()
            .setId(c.getSubject())
            .setEmail(Objects.requireNonNullElse(c.get("email", String.class), ""))
            .setFullName(Objects.requireNonNullElse(c.get("name", String.class), ""))
            .setRole(role(c.get("role", String.class)))
            .build();
        return ValidateTokenResponse.newBuilder().setValid(true).setScope(scope).setUser(user).build();
    }

    @Override
    public void getUser(GetUserRequest req, StreamObserver<UserResponse> out) {
        UUID id;
        try {
            id = UUID.fromString(req.getUserId());
        } catch (IllegalArgumentException e) {
            out.onError(Status.INVALID_ARGUMENT.withDescription("user_id no es UUID").asRuntimeException());
            return;
        }
        var user = users.findById(id)
            .map(u -> User.newBuilder().setId(u.getId().toString()).setEmail(u.getEmail())
                .setFullName(u.getFullName()).setRole(role(u.getRole().name())).build())
            .or(() -> guests.findById(id).map(g -> User.newBuilder().setId(g.getId().toString())
                .setFullName(g.getDisplayName()).setRole(Role.ROLE_GUEST).build()));
        if (user.isEmpty()) {
            out.onError(Status.NOT_FOUND.withDescription("usuario no encontrado").asRuntimeException());
            return;
        }
        out.onNext(UserResponse.newBuilder().setUser(user.get()).build());
        out.onCompleted();
    }

    private static Role role(String name) {
        return Optional.ofNullable(name).map(n -> switch (n) {
            case "TEACHER" -> Role.ROLE_TEACHER;
            case "STUDENT" -> Role.ROLE_STUDENT;
            case "GUEST" -> Role.ROLE_GUEST;
            default -> Role.ROLE_UNSPECIFIED;
        }).orElse(Role.ROLE_UNSPECIFIED);
    }

    private static ValidateTokenResponse error(String code, String msg) {
        return ValidateTokenResponse.newBuilder().setValid(false).setErrorCode(code).setErrorMessage(msg).build();
    }
}
