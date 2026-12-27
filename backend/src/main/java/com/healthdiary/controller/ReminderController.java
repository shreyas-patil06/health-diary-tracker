package com.healthdiary.controller;

import com.healthdiary.dto.ReminderDtos;
import com.healthdiary.entity.MedicationHistory;
import com.healthdiary.entity.User;
import com.healthdiary.service.AuthService;
import com.healthdiary.service.ReminderService;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/api/reminders")
public class ReminderController {

    private final AuthService authService;
    private final ReminderService reminderService;

    public ReminderController(AuthService authService, ReminderService reminderService) {
        this.authService = authService;
        this.reminderService = reminderService;
    }

    @GetMapping
    public ResponseEntity<List<ReminderDtos.ReminderDto>> list(Authentication auth) {
        User user = authService.requireUserByEmail(auth.getName());
        return ResponseEntity.ok(reminderService.list(user));
    }

    @GetMapping("/today")
    public ResponseEntity<List<ReminderDtos.ScheduleItemDto>> todaySchedule(Authentication auth) {
        User user = authService.requireUserByEmail(auth.getName());
        return ResponseEntity.ok(reminderService.getTodaySchedule(user));
    }

    @GetMapping("/history")
    public ResponseEntity<Page<ReminderDtos.MedicationHistoryDto>> history(
            Authentication auth,
            @RequestParam(required = false) MedicationHistory.Status status,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) String search,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        User user = authService.requireUserByEmail(auth.getName());
        int safePage = Math.max(0, page);
        int safeSize = Math.min(Math.max(1, size), 100);
        return ResponseEntity.ok(
                reminderService.getHistory(user, status, from, to, search, PageRequest.of(safePage, safeSize))
        );
    }

    @PostMapping
    public ResponseEntity<ReminderDtos.ReminderDto> create(
            Authentication auth,
            @Valid @RequestBody ReminderDtos.ReminderRequest request
    ) {
        User user = authService.requireUserByEmail(auth.getName());
        return ResponseEntity.status(HttpStatus.CREATED).body(reminderService.create(user, request));
    }

    @PutMapping("/{id}")
    public ResponseEntity<ReminderDtos.ReminderDto> update(
            Authentication auth,
            @PathVariable Long id,
            @Valid @RequestBody ReminderDtos.ReminderRequest request
    ) {
        User user = authService.requireUserByEmail(auth.getName());
        return ResponseEntity.ok(reminderService.update(user, id, request));
    }

    @PostMapping("/{id}/taken")
    public ResponseEntity<ReminderDtos.MedicationHistoryDto> markTaken(
            Authentication auth,
            @PathVariable Long id,
            @RequestBody(required = false) ReminderDtos.LogDoseRequest request
    ) {
        User user = authService.requireUserByEmail(auth.getName());
        return ResponseEntity.ok(reminderService.logDose(user, id, MedicationHistory.Status.TAKEN, request));
    }

    @PostMapping("/{id}/skipped")
    public ResponseEntity<ReminderDtos.MedicationHistoryDto> markSkipped(
            Authentication auth,
            @PathVariable Long id,
            @RequestBody(required = false) ReminderDtos.LogDoseRequest request
    ) {
        User user = authService.requireUserByEmail(auth.getName());
        return ResponseEntity.ok(reminderService.logDose(user, id, MedicationHistory.Status.SKIPPED, request));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(Authentication auth, @PathVariable Long id) {
        User user = authService.requireUserByEmail(auth.getName());
        reminderService.delete(user, id);
        return ResponseEntity.noContent().build();
    }
}
