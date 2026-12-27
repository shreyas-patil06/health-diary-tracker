package com.healthdiary;

import com.healthdiary.dto.AuthDtos;
import com.healthdiary.entity.User;
import com.healthdiary.entity.UserProfile;
import com.healthdiary.exception.ConflictException;
import com.healthdiary.repository.PasswordResetTokenRepository;
import com.healthdiary.repository.UserProfileRepository;
import com.healthdiary.repository.UserRepository;
import com.healthdiary.service.ActivityLogService;
import com.healthdiary.service.AuthService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AuthServiceTest {

    @Mock
    private UserRepository userRepository;

    @Mock
    private UserProfileRepository userProfileRepository;

    @Mock
    private PasswordResetTokenRepository resetTokenRepository;

    @Mock
    private ActivityLogService activityLogService;

    private PasswordEncoder passwordEncoder;
    private AuthService authService;

    @BeforeEach
    void setUp() {
        passwordEncoder = new BCryptPasswordEncoder(4);
        Clock fixedClock = Clock.fixed(Instant.parse("2026-01-15T10:00:00Z"), ZoneOffset.UTC);
        authService = new AuthService(
                userRepository,
                userProfileRepository,
                resetTokenRepository,
                passwordEncoder,
                activityLogService,
                fixedClock,
                null,
                "",
                "http://localhost:3000"
        );
    }

    @Test
    void registersUserWithBcryptHashedPasswordAndUserRole() {
        when(userRepository.existsByEmailIgnoreCase("maya@example.com")).thenReturn(false);
        when(userRepository.save(any(User.class))).thenAnswer(inv -> {
            User u = inv.getArgument(0);
            u.setId(42L);
            return u;
        });
        when(userProfileRepository.save(any(UserProfile.class))).thenAnswer(inv -> inv.getArgument(0));

        AuthDtos.RegisterRequest req = new AuthDtos.RegisterRequest(
                "Maya Patel", "Maya@Example.com", "+15551234567", "SecurePass123!", true
        );

        AuthDtos.UserSummaryDto result = authService.register(req);

        ArgumentCaptor<User> captor = ArgumentCaptor.forClass(User.class);
        verify(userRepository).save(captor.capture());
        User saved = captor.getValue();

        assertEquals("maya@example.com", result.email());
        assertEquals(User.Role.USER, saved.getRole());
        assertNotEquals("SecurePass123!", saved.getPasswordHash());
        assertTrue(passwordEncoder.matches("SecurePass123!", saved.getPasswordHash()));
        verify(userProfileRepository).save(any(UserProfile.class));
    }

    @Test
    void rejectsDuplicateEmailRegistration() {
        when(userRepository.existsByEmailIgnoreCase("maya@example.com")).thenReturn(true);

        AuthDtos.RegisterRequest req = new AuthDtos.RegisterRequest(
                "Maya Patel", "maya@example.com", "", "SecurePass123!", true
        );

        assertThrows(ConflictException.class, () -> authService.register(req));
        verify(userRepository, never()).save(any());
    }
}
