package com.healthdiary.dto;

import com.healthdiary.entity.User;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.time.Instant;

public final class AuthDtos {

    private AuthDtos() {}

    public record RegisterRequest(
            @NotBlank(message = "Full name is required.")
            @Size(min = 2, max = 120, message = "Full name must be between 2 and 120 characters.")
            String fullName,

            @NotBlank(message = "Email is required.")
            @Email(message = "Enter a valid email address.")
            @Size(max = 160)
            String email,

            @Size(max = 24)
            String phone,

            @NotBlank(message = "Password is required.")
            @Size(min = 8, max = 128, message = "Password must be at least 8 characters.")
            String password,

            @AssertTrue(message = "You must accept the terms and conditions.")
            boolean acceptedTerms
    ) {}

    public record LoginRequest(
            @NotBlank(message = "Email is required.")
            @Email(message = "Enter a valid email address.")
            String email,

            @NotBlank(message = "Password is required.")
            String password
    ) {}

    public record ForgotPasswordRequest(
            @NotBlank(message = "Email is required.")
            @Email(message = "Enter a valid email address.")
            String email
    ) {}

    public record ResetPasswordRequest(
            @NotBlank(message = "Reset token is required.")
            String token,

            @NotBlank(message = "New password is required.")
            @Size(min = 8, max = 128, message = "Password must be at least 8 characters.")
            String newPassword
    ) {}

    public record ChangePasswordRequest(
            @NotBlank(message = "Current password is required.")
            String currentPassword,

            @NotBlank(message = "New password is required.")
            @Size(min = 8, max = 128, message = "New password must be at least 8 characters.")
            String newPassword
    ) {}

    public record UserSummaryDto(
            Long id,
            String fullName,
            String email,
            String phone,
            User.Role role,
            boolean active,
            Instant createdAt
    ) {
        public static UserSummaryDto from(User u) {
            return new UserSummaryDto(
                    u.getId(),
                    u.getFullName(),
                    u.getEmail(),
                    u.getPhone(),
                    u.getRole(),
                    u.isActive(),
                    u.getCreatedAt()
            );
        }
    }

    public record MessageResponse(String message) {}
}
