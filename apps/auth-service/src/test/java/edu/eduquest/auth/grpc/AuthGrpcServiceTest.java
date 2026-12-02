package edu.eduquest.auth.grpc;

import static org.junit.jupiter.api.Assertions.*;

import edu.eduquest.auth.token.JwtService;
import edu.eduquest.auth.user.User;
import edu.eduquest.auth.user.UserRepository;
import edu.eduquest.auth.v1.AuthServiceGrpc;
import edu.eduquest.auth.v1.GetUserRequest;
import edu.eduquest.auth.v1.Role;
import edu.eduquest.auth.v1.ValidateTokenRequest;
import io.grpc.ManagedChannel;
import io.grpc.ManagedChannelBuilder;
import io.grpc.Status;
import io.grpc.StatusRuntimeException;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

@SpringBootTest
class AuthGrpcServiceTest {
    @Autowired GrpcServer server;
    @Autowired JwtService jwt;
    @Autowired UserRepository users;

    ManagedChannel channel;
    AuthServiceGrpc.AuthServiceBlockingStub stub;

    @BeforeEach
    void connect() {
        channel = ManagedChannelBuilder.forAddress("localhost", server.getPort()).usePlaintext().build();
        stub = AuthServiceGrpc.newBlockingStub(channel);
    }

    @AfterEach
    void close() { channel.shutdownNow(); }

    private ValidateTokenRequest req(String token, String scope) {
        return ValidateTokenRequest.newBuilder().setToken(token).setExpectedScope(scope).build();
    }

    @Test
    void validatesAccessTokenOverTheWire() {
        var u = users.save(new User("est@test.dev", "x", "Estudiante", User.Role.STUDENT));
        var res = stub.validateToken(req(jwt.accessToken(u), "access"));
        assertTrue(res.getValid());
        assertEquals(u.getId().toString(), res.getUser().getId());
        assertEquals(Role.ROLE_STUDENT, res.getUser().getRole());

        var got = stub.getUser(GetUserRequest.newBuilder().setUserId(u.getId().toString()).build());
        assertEquals("est@test.dev", got.getUser().getEmail());
    }

    @Test
    void guestTokenWithWrongScopeIsRejected() {
        var guest = jwt.guestToken(UUID.randomUUID(), "AnaPro");
        var ok = stub.validateToken(req(guest, "guest"));
        assertTrue(ok.getValid());
        assertEquals(Role.ROLE_GUEST, ok.getUser().getRole());
        assertTrue(stub.validateToken(req(guest, "")).getValid()); // sin scope esperado: acepta cualquiera

        var wrong = stub.validateToken(req(guest, "access"));
        assertFalse(wrong.getValid());
        assertEquals("SCOPE_MISMATCH", wrong.getErrorCode());
    }

    @Test
    void garbageTokenAndUnknownUser() {
        assertEquals("TOKEN_INVALID", stub.validateToken(req("no.es.jwt", "")).getErrorCode());
        var e = assertThrows(StatusRuntimeException.class,
            () -> stub.getUser(GetUserRequest.newBuilder().setUserId(UUID.randomUUID().toString()).build()));
        assertEquals(Status.Code.NOT_FOUND, e.getStatus().getCode());
    }
}
