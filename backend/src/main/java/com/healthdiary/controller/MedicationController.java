package com.healthdiary.controller;

import com.healthdiary.dto.MedicationDtos;
import com.healthdiary.entity.User;
import com.healthdiary.service.AuthService;
import com.healthdiary.service.MedicationService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/medications")
public class MedicationController {

    private final AuthService authService;
    private final MedicationService medicationService;

    public MedicationController(AuthService authService, MedicationService medicationService) {
        this.authService = authService;
        this.medicationService = medicationService;
    }

    @GetMapping
    public ResponseEntity<List<MedicationDtos.MedicationDto>> list(
            Authentication auth,
            @RequestParam(required = false) Boolean active,
            @RequestParam(required = false) String category,
            @RequestParam(required = false) String search
    ) {
        User user = authService.requireUserByEmail(auth.getName());
        return ResponseEntity.ok(medicationService.list(user, active, category, search));
    }

    @GetMapping("/{id}")
    public ResponseEntity<MedicationDtos.MedicationDto> getById(Authentication auth, @PathVariable Long id) {
        User user = authService.requireUserByEmail(auth.getName());
        return ResponseEntity.ok(medicationService.getById(user, id));
    }

    @PostMapping
    public ResponseEntity<MedicationDtos.MedicationDto> create(
            Authentication auth,
            @Valid @RequestBody MedicationDtos.MedicationRequest request
    ) {
        User user = authService.requireUserByEmail(auth.getName());
        return ResponseEntity.status(HttpStatus.CREATED).body(medicationService.create(user, request));
    }

    @PutMapping("/{id}")
    public ResponseEntity<MedicationDtos.MedicationDto> update(
            Authentication auth,
            @PathVariable Long id,
            @Valid @RequestBody MedicationDtos.MedicationRequest request
    ) {
        User user = authService.requireUserByEmail(auth.getName());
        return ResponseEntity.ok(medicationService.update(user, id, request));
    }

    @PatchMapping("/{id}/toggle")
    public ResponseEntity<MedicationDtos.MedicationDto> toggle(Authentication auth, @PathVariable Long id) {
        User user = authService.requireUserByEmail(auth.getName());
        return ResponseEntity.ok(medicationService.toggleActive(user, id));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(Authentication auth, @PathVariable Long id) {
        User user = authService.requireUserByEmail(auth.getName());
        medicationService.delete(user, id);
        return ResponseEntity.noContent().build();
    }
}
