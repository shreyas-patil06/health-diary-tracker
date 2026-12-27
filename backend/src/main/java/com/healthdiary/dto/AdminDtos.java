package com.healthdiary.dto;

import com.healthdiary.entity.ActivityLog;
import com.healthdiary.entity.User;
import jakarta.validation.constraints.NotNull;

import java.time.Instant;
import java.util.List;

public final class AdminDtos {

    private AdminDtos() {}

    public record UserStatusRequest(
            @NotNull(message = "Active flag is required.")
            Boolean active
    ) {}

    /**
     * Privacy-safe user metadata exposed to admins.
     * Deliberately excludes personal vital signs, medication names, and password hashes.
     */
    public record AdminUserDto(
            Long id,
            String fullName,
            String email,
            String phone,
            User.Role role,
            boolean active,
            Instant createdAt,
            long totalVitalRecords,
            long activeMedicationCount
    ) {}

    public record ActivityLogDto(
            Long id,
            Long userId,
            String action,
            String category,
            String description,
            Instant createdAt
    ) {
        public static ActivityLogDto from(ActivityLog a) {
            return new ActivityLogDto(
                    a.getId(),
                    a.getUser() != null ? a.getUser().getId() : null,
                    a.getAction(),
                    a.getCategory(),
                    a.getDescription(),
                    a.getCreatedAt()
            );
        }
    }

    public record AdminDashboardDto(
            long totalUsers,
            long activeUsers,
            long inactiveUsers,
            long newUsersLast30Days,
            long unreadMessages,
            long totalVitalEntries,
            long totalMedications,
            List<AdminUserDto> recentUsers,
            List<ActivityLogDto> recentActivity
    ) {}

    public record AdminReportsDto(
            long totalUsers,
            long activeUsers,
            long newUsersLast7Days,
            long newUsersLast30Days,
            long totalVitalEntries,
            long totalMedications,
            long totalMessages,
            long unreadMessages
    ) {}
}
