package com.healthdiary.controller;

import com.healthdiary.dto.ProfileDtos;
import com.healthdiary.entity.User;
import com.healthdiary.service.AuthService;
import com.healthdiary.service.ProfileService;
import jakarta.validation.Valid;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/users/me")
public class ProfileController {

    private final AuthService authService;
    private final ProfileService profileService;

    public ProfileController(AuthService authService, ProfileService profileService) {
        this.authService = authService;
        this.profileService = profileService;
    }

    @GetMapping
    public ResponseEntity<ProfileDtos.ProfileDto> getProfile(Authentication auth) {
        User user = authService.requireUserByEmail(auth.getName());
        return ResponseEntity.ok(profileService.getProfile(user));
    }

    @PutMapping
    public ResponseEntity<ProfileDtos.ProfileDto> updateProfile(
            Authentication auth,
            @Valid @RequestBody ProfileDtos.ProfileUpdateRequest request
    ) {
        User user = authService.requireUserByEmail(auth.getName());
        return ResponseEntity.ok(profileService.updateProfile(user, request));
    }

    @PostMapping(value = "/profile-photo", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<ProfileDtos.ProfileDto> uploadProfilePhoto(
            Authentication auth,
            @RequestPart("file") MultipartFile file
    ) {
        User user = authService.requireUserByEmail(auth.getName());
        return ResponseEntity.ok(profileService.uploadProfilePhoto(user, file));
    }

    @PutMapping("/notifications")
    public ResponseEntity<ProfileDtos.ProfileDto> updateNotifications(
            Authentication auth,
            @Valid @RequestBody ProfileDtos.NotificationPrefsRequest request
    ) {
        User user = authService.requireUserByEmail(auth.getName());
        return ResponseEntity.ok(profileService.updateNotificationPreferences(user, request));
    }
}
