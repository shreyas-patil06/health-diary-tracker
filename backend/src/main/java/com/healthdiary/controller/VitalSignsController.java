package com.healthdiary.controller;

import com.healthdiary.dto.VitalDtos;
import com.healthdiary.entity.User;
import com.healthdiary.entity.VitalSign;
import com.healthdiary.service.AuthService;
import com.healthdiary.service.VitalSignService;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;

@RestController
@RequestMapping("/api/vitals")
public class VitalSignsController {

    private final AuthService authService;
    private final VitalSignService vitalSignService;

    public VitalSignsController(AuthService authService, VitalSignService vitalSignService) {
        this.authService = authService;
        this.vitalSignService = vitalSignService;
    }

    @GetMapping
    public ResponseEntity<Page<VitalDtos.VitalDto>> list(
            Authentication auth,
            @RequestParam(required = false) VitalSign.VitalType type,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime to,
            @RequestParam(required = false) String search,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        User user = authService.requireUserByEmail(auth.getName());
        int safePage = Math.max(0, page);
        int safeSize = Math.min(Math.max(1, size), 100);
        return ResponseEntity.ok(
                vitalSignService.list(user, type, from, to, search, PageRequest.of(safePage, safeSize))
        );
    }

    @GetMapping("/{id}")
    public ResponseEntity<VitalDtos.VitalDto> getById(Authentication auth, @PathVariable Long id) {
        User user = authService.requireUserByEmail(auth.getName());
        return ResponseEntity.ok(vitalSignService.getById(user, id));
    }

    @PostMapping
    public ResponseEntity<VitalDtos.VitalDto> create(
            Authentication auth,
            @Valid @RequestBody VitalDtos.VitalRequest request
    ) {
        User user = authService.requireUserByEmail(auth.getName());
        return ResponseEntity.status(HttpStatus.CREATED).body(vitalSignService.create(user, request));
    }

    @PutMapping("/{id}")
    public ResponseEntity<VitalDtos.VitalDto> update(
            Authentication auth,
            @PathVariable Long id,
            @Valid @RequestBody VitalDtos.VitalRequest request
    ) {
        User user = authService.requireUserByEmail(auth.getName());
        return ResponseEntity.ok(vitalSignService.update(user, id, request));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(Authentication auth, @PathVariable Long id) {
        User user = authService.requireUserByEmail(auth.getName());
        vitalSignService.delete(user, id);
        return ResponseEntity.noContent().build();
    }
}
