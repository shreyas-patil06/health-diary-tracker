package com.healthdiary.controller;

import com.healthdiary.dto.ContactDtos;
import com.healthdiary.service.AdminService;
import com.healthdiary.service.ContactService;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/contact")
public class ContactController {

    private final ContactService contactService;
    private final AdminService adminService;

    public ContactController(ContactService contactService, AdminService adminService) {
        this.contactService = contactService;
        this.adminService = adminService;
    }

    @PostMapping
    public ResponseEntity<ContactDtos.ContactMessageDto> submit(
            @Valid @RequestBody ContactDtos.ContactRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED).body(contactService.submit(request));
    }

    @GetMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Page<ContactDtos.ContactMessageDto>> list(
            @RequestParam(required = false) Boolean read,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        int safePage = Math.max(0, page);
        int safeSize = Math.min(Math.max(1, size), 100);
        return ResponseEntity.ok(adminService.listMessages(read, PageRequest.of(safePage, safeSize)));
    }
}
