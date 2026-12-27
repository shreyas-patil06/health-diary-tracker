package com.healthdiary.service;

import com.healthdiary.dto.ProfileDtos;
import com.healthdiary.entity.User;
import com.healthdiary.entity.UserProfile;
import com.healthdiary.exception.BadRequestException;
import com.healthdiary.repository.UserProfileRepository;
import com.healthdiary.repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.math.BigDecimal;
import java.util.Base64;
import java.util.Set;

@Service
public class ProfileService {

    private static final long MAX_PHOTO_BYTES = 2L * 1024L * 1024L;
    private static final Set<String> ALLOWED_CONTENT_TYPES = Set.of(
            "image/jpeg", "image/png", "image/webp"
    );

    private final UserRepository userRepository;
    private final UserProfileRepository userProfileRepository;
    private final ActivityLogService activityLogService;

    public ProfileService(
            UserRepository userRepository,
            UserProfileRepository userProfileRepository,
            ActivityLogService activityLogService
    ) {
        this.userRepository = userRepository;
        this.userProfileRepository = userProfileRepository;
        this.activityLogService = activityLogService;
    }

    @Transactional(readOnly = true)
    public ProfileDtos.ProfileDto getProfile(User user) {
        UserProfile profile = userProfileRepository.findByUserId(user.getId()).orElse(null);
        BigDecimal bmi = profile == null ? null : VitalSignService.calculateBmi(profile.getWeightKg(), profile.getHeightCm());
        return ProfileDtos.ProfileDto.from(user, profile, bmi);
    }

    @Transactional
    public ProfileDtos.ProfileDto updateProfile(User user, ProfileDtos.ProfileUpdateRequest req) {
        if (req.fullName() != null && !req.fullName().isBlank()) {
            user.setFullName(req.fullName().trim());
        }
        if (req.phone() != null) {
            user.setPhone(req.phone().trim());
        }
        userRepository.save(user);

        UserProfile profile = getOrCreateProfile(user);
        profile.setDateOfBirth(req.dateOfBirth());
        profile.setGender(clean(req.gender()));
        profile.setHeightCm(req.heightCm());
        profile.setWeightKg(req.weightKg());
        profile.setBloodGroup(clean(req.bloodGroup()));
        profile.setAddress(clean(req.address()));
        UserProfile saved = userProfileRepository.save(profile);

        activityLogService.record(user, "PROFILE_UPDATED", "PROFILE", "User updated personal profile details.");
        BigDecimal bmi = VitalSignService.calculateBmi(saved.getWeightKg(), saved.getHeightCm());
        return ProfileDtos.ProfileDto.from(user, saved, bmi);
    }

    @Transactional
    public ProfileDtos.ProfileDto updateNotificationPreferences(User user, ProfileDtos.NotificationPrefsRequest req) {
        UserProfile profile = getOrCreateProfile(user);
        profile.setEmailNotifications(req.emailNotifications());
        profile.setBrowserNotifications(req.browserNotifications());
        UserProfile saved = userProfileRepository.save(profile);

        activityLogService.record(user, "PREFERENCES_UPDATED", "SETTINGS", "Notification preferences updated.");
        BigDecimal bmi = VitalSignService.calculateBmi(saved.getWeightKg(), saved.getHeightCm());
        return ProfileDtos.ProfileDto.from(user, saved, bmi);
    }

    @Transactional
    public ProfileDtos.ProfileDto uploadProfilePhoto(User user, MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new BadRequestException("Please select an image file to upload.");
        }
        if (file.getSize() > MAX_PHOTO_BYTES) {
            throw new BadRequestException("Profile photo must be 2 MB or smaller.");
        }
        String contentType = file.getContentType() == null ? "" : file.getContentType().toLowerCase();
        if (!ALLOWED_CONTENT_TYPES.contains(contentType)) {
            throw new BadRequestException("Only JPEG, PNG, and WebP images are allowed.");
        }

        try {
            byte[] bytes = file.getBytes();
            if (!matchesImageMagicBytes(bytes, contentType)) {
                throw new BadRequestException("Uploaded file content does not match a valid image.");
            }
            String dataUrl = "data:" + contentType + ";base64," + Base64.getEncoder().encodeToString(bytes);
            UserProfile profile = getOrCreateProfile(user);
            profile.setProfilePhotoUrl(dataUrl);
            UserProfile saved = userProfileRepository.save(profile);

            activityLogService.record(user, "PHOTO_UPDATED", "PROFILE", "Profile photo updated.");
            BigDecimal bmi = VitalSignService.calculateBmi(saved.getWeightKg(), saved.getHeightCm());
            return ProfileDtos.ProfileDto.from(user, saved, bmi);
        } catch (IOException ex) {
            throw new BadRequestException("Unable to read the uploaded image file.");
        }
    }

    private UserProfile getOrCreateProfile(User user) {
        return userProfileRepository.findByUserId(user.getId())
                .orElseGet(() -> {
                    UserProfile created = new UserProfile();
                    created.setUser(user);
                    return created;
                });
    }

    private boolean matchesImageMagicBytes(byte[] bytes, String contentType) {
        if (bytes.length < 12) return false;
        return switch (contentType) {
            case "image/jpeg" -> (bytes[0] & 0xFF) == 0xFF && (bytes[1] & 0xFF) == 0xD8 && (bytes[2] & 0xFF) == 0xFF;
            case "image/png" -> (bytes[0] & 0xFF) == 0x89 && bytes[1] == 'P' && bytes[2] == 'N' && bytes[3] == 'G';
            case "image/webp" -> bytes[0] == 'R' && bytes[1] == 'I' && bytes[2] == 'F' && bytes[3] == 'F'
                    && bytes[8] == 'W' && bytes[9] == 'E' && bytes[10] == 'B' && bytes[11] == 'P';
            default -> false;
        };
    }

    private String clean(String value) {
        return value == null ? "" : value.trim();
    }
}
