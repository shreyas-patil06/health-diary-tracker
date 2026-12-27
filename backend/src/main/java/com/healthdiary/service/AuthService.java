package com.healthdiary.service;

import com.healthdiary.dto.AuthDtos;
import com.healthdiary.entity.PasswordResetToken;
import com.healthdiary.entity.User;
import com.healthdiary.entity.UserProfile;
import com.healthdiary.exception.BadRequestException;
import com.healthdiary.exception.ConflictException;
import com.healthdiary.exception.ResourceNotFoundException;
import com.healthdiary.repository.PasswordResetTokenRepository;
import com.healthdiary.repository.UserProfileRepository;
import com.healthdiary.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.LocalDateTime;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Optional;

@Service
public class AuthService {

    private static final Logger log = LoggerFactory.getLogger(AuthService.class);
    private static final SecureRandom SECURE_RANDOM = new SecureRandom();
    private static final int RESET_TOKEN_TTL_MINUTES = 30;

    private final UserRepository userRepository;
    private final UserProfileRepository userProfileRepository;
    private final PasswordResetTokenRepository resetTokenRepository;
    private final PasswordEncoder passwordEncoder;
    private final ActivityLogService activityLogService;
    private final Clock clock;
    private final JavaMailSender mailSender;
    private final String mailFrom;
    private final String appBaseUrl;

    public AuthService(
            UserRepository userRepository,
            UserProfileRepository userProfileRepository,
            PasswordResetTokenRepository resetTokenRepository,
            PasswordEncoder passwordEncoder,
            ActivityLogService activityLogService,
            Clock clock,
            @Autowired(required = false) JavaMailSender mailSender,
            @Value("${spring.mail.username:}") String mailFrom,
            @Value("${app.cors.allowed-origins:http://localhost:3000}") String allowedOrigins
    ) {
        this.userRepository = userRepository;
        this.userProfileRepository = userProfileRepository;
        this.resetTokenRepository = resetTokenRepository;
        this.passwordEncoder = passwordEncoder;
        this.activityLogService = activityLogService;
        this.clock = clock;
        this.mailSender = mailSender;
        this.mailFrom = mailFrom == null ? "" : mailFrom.trim();
        this.appBaseUrl = allowedOrigins.split(",")[0].trim();
    }

    @Transactional
    public AuthDtos.UserSummaryDto register(AuthDtos.RegisterRequest request) {
        String normalizedEmail = request.email().trim().toLowerCase();
        if (userRepository.existsByEmailIgnoreCase(normalizedEmail)) {
            throw new ConflictException("An account with this email already exists.");
        }
        if (!request.acceptedTerms()) {
            throw new BadRequestException("You must accept the terms and conditions.");
        }

        User user = new User();
        user.setFullName(request.fullName().trim());
        user.setEmail(normalizedEmail);
        user.setPhone(request.phone() == null ? "" : request.phone().trim());
        user.setPasswordHash(passwordEncoder.encode(request.password()));
        user.setRole(User.Role.USER);
        user.setActive(true);
        user.setAcceptedTerms(true);
        User saved = userRepository.save(user);

        UserProfile profile = new UserProfile();
        profile.setUser(saved);
        userProfileRepository.save(profile);

        activityLogService.record(saved, "USER_REGISTERED", "AUTH", "New user account created.");
        return AuthDtos.UserSummaryDto.from(saved);
    }

    @Transactional(readOnly = true)
    public User requireUserByEmail(String email) {
        return userRepository.findByEmailIgnoreCase(email)
                .orElseThrow(() -> new ResourceNotFoundException("User account not found."));
    }

    @Transactional(readOnly = true)
    public AuthDtos.UserSummaryDto getCurrentUserSummary(String email) {
        return AuthDtos.UserSummaryDto.from(requireUserByEmail(email));
    }

    @Transactional
    public void changePassword(String email, AuthDtos.ChangePasswordRequest request) {
        User user = requireUserByEmail(email);
        if (!passwordEncoder.matches(request.currentPassword(), user.getPasswordHash())) {
            throw new BadRequestException("Current password is incorrect.");
        }
        if (passwordEncoder.matches(request.newPassword(), user.getPasswordHash())) {
            throw new BadRequestException("New password must differ from your current password.");
        }
        user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        userRepository.save(user);
        activityLogService.record(user, "PASSWORD_CHANGED", "SECURITY", "User updated account password.");
    }

    @Transactional
    public void initiatePasswordReset(AuthDtos.ForgotPasswordRequest request) {
        String normalizedEmail = request.email().trim().toLowerCase();
        Optional<User> optUser = userRepository.findByEmailIgnoreCase(normalizedEmail);
        if (optUser.isEmpty() || !optUser.get().isActive()) {
            // Return identically whether the email exists or not to avoid account enumeration.
            return;
        }

        User user = optUser.get();
        LocalDateTime now = LocalDateTime.now(clock);
        resetTokenRepository.deleteByUserIdOrExpired(user.getId(), now);

        byte[] rawBytes = new byte[32];
        SECURE_RANDOM.nextBytes(rawBytes);
        String rawToken = Base64.getUrlEncoder().withoutPadding().encodeToString(rawBytes);

        PasswordResetToken resetToken = new PasswordResetToken();
        resetToken.setUser(user);
        resetToken.setTokenHash(sha256Hex(rawToken));
        resetToken.setExpiresAt(now.plusMinutes(RESET_TOKEN_TTL_MINUTES));
        resetTokenRepository.save(resetToken);

        sendResetEmailIfConfigured(user.getEmail(), rawToken);
        activityLogService.record(user, "PASSWORD_RESET_REQUESTED", "SECURITY", "Password reset token issued.");
    }

    @Transactional
    public void resetPassword(AuthDtos.ResetPasswordRequest request) {
        String tokenHash = sha256Hex(request.token().trim());
        PasswordResetToken resetToken = resetTokenRepository.findByTokenHash(tokenHash)
                .orElseThrow(() -> new BadRequestException("Invalid or expired reset token."));

        LocalDateTime now = LocalDateTime.now(clock);
        if (resetToken.getUsedAt() != null || resetToken.getExpiresAt().isBefore(now)) {
            throw new BadRequestException("Invalid or expired reset token.");
        }

        User user = resetToken.getUser();
        user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        userRepository.save(user);

        resetToken.setUsedAt(now);
        resetTokenRepository.save(resetToken);
        activityLogService.record(user, "PASSWORD_RESET_COMPLETED", "SECURITY", "Password reset completed.");
    }

    private void sendResetEmailIfConfigured(String recipientEmail, String rawToken) {
        if (mailSender == null || mailFrom.isBlank()) {
            log.info("SMTP is not configured; password reset email skipped for account lookup.");
            return;
        }
        try {
            SimpleMailMessage msg = new SimpleMailMessage();
            msg.setFrom(mailFrom);
            msg.setTo(recipientEmail);
            msg.setSubject("Health Diary Tracker - Password Reset");
            msg.setText("Use the following link within " + RESET_TOKEN_TTL_MINUTES
                    + " minutes to reset your password:\n\n"
                    + appBaseUrl + "/reset-password?token=" + rawToken
                    + "\n\nIf you did not request this, you can safely ignore this email.");
            mailSender.send(msg);
        } catch (Exception ex) {
            log.warn("Unable to dispatch password reset email: {}", ex.getMessage());
        }
    }

    public static String sha256Hex(String input) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hash = digest.digest(input.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hash);
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 algorithm unavailable.", ex);
        }
    }
}
