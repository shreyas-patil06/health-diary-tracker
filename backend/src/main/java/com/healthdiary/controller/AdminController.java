package com.healthdiary.controller;

import com.healthdiary.dto.AdminDtos;
import com.healthdiary.dto.ContactDtos;
import com.healthdiary.entity.User;
import com.healthdiary.service.AdminService;
import com.healthdiary.service.AuthService;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/admin")
@PreAuthorize("hasRole('ADMIN')")
public class AdminController {

    private final AuthService authService;
    private final AdminService adminService;

    public AdminController(AuthService authService, AdminService adminService) {
        this.authService = authService;
        this.adminService = adminService;
    }

    @GetMapping("/dashboard")
    public ResponseEntity<AdminDtos.AdminDashboardDto> dashboard() {
        return ResponseEntity.ok(adminService.getDashboard());
    }

    @GetMapping("/users")
    public ResponseEntity<Page<AdminDtos.AdminUserDto>> users(
            @RequestParam(required = false) String search,
            @RequestParam(required = false) Boolean active,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        int safePage = Math.max(0, page);
        int safeSize = Math.min(Math.max(1, size), 100);
        return ResponseEntity.ok(adminService.listUsers(search, active, PageRequest.of(safePage, safeSize)));
    }

    @GetMapping("/users/{id}")
    public ResponseEntity<AdminDtos.AdminUserDto> getUser(@PathVariable Long id) {
        return ResponseEntity.ok(adminService.getUser(id));
    }

    @PatchMapping("/users/{id}/status")
    public ResponseEntity<AdminDtos.AdminUserDto> updateUserStatus(
            Authentication auth,
            @PathVariable Long id,
            @Valid @RequestBody AdminDtos.UserStatusRequest request
    ) {
        User admin = authService.requireUserByEmail(auth.getName());
        return ResponseEntity.ok(adminService.updateUserStatus(admin, id, request.active()));
    }

    @GetMapping("/messages")
    public ResponseEntity<Page<ContactDtos.ContactMessageDto>> messages(
            @RequestParam(required = false) Boolean read,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        int safePage = Math.max(0, page);
        int safeSize = Math.min(Math.max(1, size), 100);
        return ResponseEntity.ok(adminService.listMessages(read, PageRequest.of(safePage, safeSize)));
    }

    @PatchMapping("/messages/{id}/read")
    public ResponseEntity<ContactDtos.ContactMessageDto> markMessageRead(
            @PathVariable Long id,
            @RequestParam(defaultValue = "true") boolean read
    ) {
        return ResponseEntity.ok(adminService.markMessageRead(id, read));
    }

    @DeleteMapping("/messages/{id}")
    public ResponseEntity<Void> deleteMessage(Authentication auth, @PathVariable Long id) {
        User admin = authService.requireUserByEmail(auth.getName());
        adminService.deleteMessage(admin, id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/reports")
    public ResponseEntity<AdminDtos.AdminReportsDto> reports() {
        return ResponseEntity.ok(adminService.getSystemReports());
    }
}
