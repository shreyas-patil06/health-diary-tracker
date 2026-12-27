package com.healthdiary.dto;

import com.healthdiary.entity.User;
import com.healthdiary.entity.UserProfile;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Past;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

public final class ProfileDtos {

    private ProfileDtos() {}

    public record ProfileUpdateRequest(
            @Size(min = 2, max = 120, message = "Full name must be between 2 and 120 characters.")
            String fullName,

            @Size(max = 24)
            String phone,

            @Past(message = "Date of birth must be in the past.")
            LocalDate dateOfBirth,

            @Size(max = 40)
            String gender,

            @DecimalMin(value = "30.0", message = "Height must be at least 30 cm.")
            @DecimalMax(value = "300.0", message = "Height must be at most 300 cm.")
            BigDecimal heightCm,

            @DecimalMin(value = "1.0", message = "Weight must be at least 1 kg.")
            @DecimalMax(value = "500.0", message = "Weight must be at most 500 kg.")
            BigDecimal weightKg,

            @Size(max = 10)
            String bloodGroup,

            @Size(max = 300)
            String address
    ) {}

    public record NotificationPrefsRequest(
            boolean emailNotifications,
            boolean browserNotifications
    ) {}

    public record ProfileDto(
            Long userId,
            String fullName,
            String email,
            String phone,
            User.Role role,
            LocalDate dateOfBirth,
            String gender,
            BigDecimal heightCm,
            BigDecimal weightKg,
            BigDecimal bmi,
            String bloodGroup,
            String address,
            String profilePhotoUrl,
            boolean emailNotifications,
            boolean browserNotifications,
            Instant updatedAt
    ) {
        public static ProfileDto from(User u, UserProfile p, BigDecimal bmi) {
            return new ProfileDto(
                    u.getId(),
                    u.getFullName(),
                    u.getEmail(),
                    u.getPhone(),
                    u.getRole(),
                    p != null ? p.getDateOfBirth() : null,
                    p != null ? p.getGender() : "",
                    p != null ? p.getHeightCm() : null,
                    p != null ? p.getWeightKg() : null,
                    bmi,
                    p != null ? p.getBloodGroup() : "",
                    p != null ? p.getAddress() : "",
                    p != null ? p.getProfilePhotoUrl() : null,
                    p == null || p.isEmailNotifications(),
                    p == null || p.isBrowserNotifications(),
                    p != null ? p.getUpdatedAt() : u.getUpdatedAt()
            );
        }
    }
}
