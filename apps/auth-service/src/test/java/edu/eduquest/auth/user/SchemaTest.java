package edu.eduquest.auth.user;

import static org.junit.jupiter.api.Assertions.*;

import edu.eduquest.auth.guest.GuestIdentity;
import edu.eduquest.auth.guest.GuestIdentityRepository;
import edu.eduquest.auth.token.RefreshToken;
import edu.eduquest.auth.token.RefreshTokenRepository;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;

// Flyway crea el esquema y Hibernate (ddl-auto=validate) confirma que coincide con las entidades.
@DataJpaTest
class SchemaTest {
    @Autowired UserRepository users;
    @Autowired RefreshTokenRepository refreshTokens;
    @Autowired GuestIdentityRepository guests;

    @Test
    void persistsTheThreeTables() {
        var u = users.save(new User("ana@test.dev", "hash", "Ana", User.Role.STUDENT));
        refreshTokens.save(new RefreshToken(UUID.randomUUID(), u.getId(), Instant.now().plusSeconds(60)));
        guests.save(new GuestIdentity("AnaPro"));

        assertTrue(users.findByEmail("ana@test.dev").isPresent());
        assertEquals(1, refreshTokens.count());
        assertEquals(1, guests.count());
    }
}
