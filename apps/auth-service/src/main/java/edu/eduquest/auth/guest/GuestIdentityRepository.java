package edu.eduquest.auth.guest;

import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface GuestIdentityRepository extends JpaRepository<GuestIdentity, UUID> {}
