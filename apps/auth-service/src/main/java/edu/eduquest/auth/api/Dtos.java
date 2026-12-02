package edu.eduquest.auth.api;

import edu.eduquest.auth.user.User;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.UUID;

public final class Dtos {
    private Dtos() {}

    public record RegisterRequest(
        @NotBlank @Email @Size(max = 255) String email,
        @NotBlank @Size(min = 8, max = 72) String password, // 72 = límite de BCrypt
        @NotBlank @Size(max = 120) String fullName,
        User.Role role) {}

    public record LoginRequest(@NotBlank String email, @NotBlank String password) {}

    public record RefreshRequest(@NotBlank String refreshToken) {}

    public record UserDto(UUID id, String email, String fullName, String role) {
        static UserDto of(User u) { return new UserDto(u.getId(), u.getEmail(), u.getFullName(), u.getRole().name()); }
    }

    public record GuestRequest(@NotBlank @Size(min = 2, max = 40) String displayName) {}

    public record GuestResponse(String guestToken, long expiresIn, UserDto guest) {}

    public record TokenResponse(String accessToken, String refreshToken, long expiresIn, UserDto user) {}
}
