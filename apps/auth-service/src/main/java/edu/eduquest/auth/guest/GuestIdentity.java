package edu.eduquest.auth.guest;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "guest_identities")
public class GuestIdentity {
    @Id private UUID id;
    @Column(name = "display_name", nullable = false) private String displayName;
    @Column(name = "created_at", nullable = false) private Instant createdAt;
    @Column(name = "migrated_user_id") private UUID migratedUserId;

    protected GuestIdentity() {}

    public GuestIdentity(String displayName) {
        this.id = UUID.randomUUID();
        this.displayName = displayName;
        this.createdAt = Instant.now();
    }

    public UUID getId() { return id; }
    public String getDisplayName() { return displayName; }
}
