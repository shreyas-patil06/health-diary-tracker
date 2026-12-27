package com.healthdiary.controller;

import com.healthdiary.dto.ReminderDtos;
import com.healthdiary.dto.ReportDtos;
import com.healthdiary.dto.VitalDtos;
import com.healthdiary.entity.User;
import com.healthdiary.service.AuthService;
import com.healthdiary.service.HealthHistoryService;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/api/history")
public class HealthHistoryController {

    private final AuthService authService;
    private final HealthHistoryService healthHistoryService;

    public HealthHistoryController(AuthService authService, HealthHistoryService healthHistoryService) {
        this.authService = authService;
        this.healthHistoryService = healthHistoryService;
    }

    @GetMapping
    public ResponseEntity<ReportDtos.HistoryDto> combined(
            Authentication auth,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to
    ) {
        User user = authService.requireUserByEmail(auth.getName());
        return ResponseEntity.ok(healthHistoryService.getCombinedHistory(user, from, to));
    }

    @GetMapping("/vitals")
    public ResponseEntity<List<VitalDtos.VitalDto>> vitals(
            Authentication auth,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to
    ) {
        User user = authService.requireUserByEmail(auth.getName());
        return ResponseEntity.ok(healthHistoryService.getVitalHistory(user, from, to));
    }

    @GetMapping("/medications")
    public ResponseEntity<List<ReminderDtos.MedicationHistoryDto>> medications(
            Authentication auth,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to
    ) {
        User user = authService.requireUserByEmail(auth.getName());
        return ResponseEntity.ok(healthHistoryService.getMedicationHistory(user, from, to));
    }
}
