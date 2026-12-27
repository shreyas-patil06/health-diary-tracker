package com.healthdiary.service;

import com.healthdiary.dto.AdminDtos;
import com.healthdiary.dto.ContactDtos;
import com.healthdiary.entity.ContactMessage;
import com.healthdiary.entity.User;
import com.healthdiary.exception.BadRequestException;
import com.healthdiary.exception.ResourceNotFoundException;
import com.healthdiary.repository.ActivityLogRepository;
import com.healthdiary.repository.ContactMessageRepository;
import com.healthdiary.repository.MedicationRepository;
import com.healthdiary.repository.UserRepository;
import com.healthdiary.repository.VitalSignRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;

/**
 * Privacy-safe administrative service.
 * Exposes account metadata and aggregate totals only — never private vital signs or medication details.
 */
@Service
public class AdminService {

    private final UserRepository userRepository;
    private final VitalSignRepository vitalSignRepository;
    private final MedicationRepository medicationRepository;
    private final ContactMessageRepository contactMessageRepository;
    private final ActivityLogRepository activityLogRepository;
    private final ActivityLogService activityLogService;
    private final Clock clock;

    public AdminService(
            UserRepository userRepository,
            VitalSignRepository vitalSignRepository,
            MedicationRepository medicationRepository,
            ContactMessageRepository contactMessageRepository,
            ActivityLogRepository activityLogRepository,
            ActivityLogService activityLogService,
            Clock clock
    ) {
        this.userRepository = userRepository;
        this.vitalSignRepository = vitalSignRepository;
        this.medicationRepository = medicationRepository;
        this.contactMessageRepository = contactMessageRepository;
        this.activityLogRepository = activityLogRepository;
        this.activityLogService = activityLogService;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public AdminDtos.AdminDashboardDto getDashboard() {
        long totalUsers = userRepository.countByRole(User.Role.USER);
        long activeUsers = userRepository.countByRoleAndIsActiveTrue(User.Role.USER);
        Instant thirtyDaysAgo = clock.instant().minus(30, ChronoUnit.DAYS);

        List<AdminDtos.AdminUserDto> recentUsers = userRepository.findTop10ByRoleOrderByCreatedAtDesc(User.Role.USER)
                .stream()
                .map(this::toAdminUserDto)
                .toList();

        List<AdminDtos.ActivityLogDto> recentActivity = activityLogRepository.findTop20ByOrderByCreatedAtDesc()
                .stream()
                .map(AdminDtos.ActivityLogDto::from)
                .toList();

        return new AdminDtos.AdminDashboardDto(
                totalUsers,
                activeUsers,
                Math.max(0, totalUsers - activeUsers),
                userRepository.countByRoleAndCreatedAtAfter(User.Role.USER, thirtyDaysAgo),
                contactMessageRepository.countByIsReadFalse(),
                vitalSignRepository.count(),
                medicationRepository.count(),
                recentUsers,
                recentActivity
        );
    }

    @Transactional(readOnly = true)
    public Page<AdminDtos.AdminUserDto> listUsers(String search, Boolean active, Pageable pageable) {
        String cleanSearch = (search == null || search.isBlank()) ? null : search.trim();
        return userRepository.searchByRole(User.Role.USER, cleanSearch, active, pageable)
                .map(this::toAdminUserDto);
    }

    @Transactional(readOnly = true)
    public AdminDtos.AdminUserDto getUser(Long id) {
        User user = userRepository.findById(id)
                .filter(u -> u.getRole() == User.Role.USER)
                .orElseThrow(() -> new ResourceNotFoundException("User account not found."));
        return toAdminUserDto(user);
    }

    @Transactional
    public AdminDtos.AdminUserDto updateUserStatus(User adminActor, Long targetUserId, boolean active) {
        if (adminActor.getId().equals(targetUserId)) {
            throw new BadRequestException("Administrators cannot deactivate their own account.");
        }
        User target = userRepository.findById(targetUserId)
                .filter(u -> u.getRole() == User.Role.USER)
                .orElseThrow(() -> new ResourceNotFoundException("User account not found."));
        target.setActive(active);
        User saved = userRepository.save(target);

        activityLogService.record(adminActor, active ? "USER_ACTIVATED" : "USER_DEACTIVATED",
                "ADMIN", "Updated account status for user ID " + saved.getId() + ".");
        return toAdminUserDto(saved);
    }

    @Transactional(readOnly = true)
    public Page<ContactDtos.ContactMessageDto> listMessages(Boolean read, Pageable pageable) {
        Page<ContactMessage> page = read == null
                ? contactMessageRepository.findAllByOrderByCreatedAtDesc(pageable)
                : contactMessageRepository.findByIsReadOrderByCreatedAtDesc(read, pageable);
        return page.map(ContactDtos.ContactMessageDto::from);
    }

    @Transactional
    public ContactDtos.ContactMessageDto markMessageRead(Long id, boolean read) {
        ContactMessage msg = contactMessageRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Contact message not found."));
        msg.setRead(read);
        return ContactDtos.ContactMessageDto.from(contactMessageRepository.save(msg));
    }

    @Transactional
    public void deleteMessage(User adminActor, Long id) {
        ContactMessage msg = contactMessageRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Contact message not found."));
        contactMessageRepository.delete(msg);
        activityLogService.record(adminActor, "CONTACT_DELETED", "ADMIN", "Deleted contact message ID " + id + ".");
    }

    @Transactional(readOnly = true)
    public AdminDtos.AdminReportsDto getSystemReports() {
        Instant now = clock.instant();
        return new AdminDtos.AdminReportsDto(
                userRepository.countByRole(User.Role.USER),
                userRepository.countByRoleAndIsActiveTrue(User.Role.USER),
                userRepository.countByRoleAndCreatedAtAfter(User.Role.USER, now.minus(7, ChronoUnit.DAYS)),
                userRepository.countByRoleAndCreatedAtAfter(User.Role.USER, now.minus(30, ChronoUnit.DAYS)),
                vitalSignRepository.count(),
                medicationRepository.count(),
                contactMessageRepository.count(),
                contactMessageRepository.countByIsReadFalse()
        );
    }

    private AdminDtos.AdminUserDto toAdminUserDto(User u) {
        return new AdminDtos.AdminUserDto(
                u.getId(),
                u.getFullName(),
                u.getEmail(),
                u.getPhone(),
                u.getRole(),
                u.isActive(),
                u.getCreatedAt(),
                vitalSignRepository.countByUserId(u.getId()),
                medicationRepository.countByUserIdAndIsActiveTrue(u.getId())
        );
    }
}
