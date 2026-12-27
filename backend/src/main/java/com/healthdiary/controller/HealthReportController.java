package com.healthdiary.controller;

import com.healthdiary.dto.ReportDtos;
import com.healthdiary.entity.User;
import com.healthdiary.service.AuthService;
import com.healthdiary.service.HealthReportService;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;

@RestController
@RequestMapping("/api/reports")
public class HealthReportController {

    private final AuthService authService;
    private final HealthReportService reportService;

    public HealthReportController(AuthService authService, HealthReportService reportService) {
        this.authService = authService;
        this.reportService = reportService;
    }

    @GetMapping("/weekly")
    public ResponseEntity<ReportDtos.ReportSummaryDto> weekly(Authentication auth) {
        User user = authService.requireUserByEmail(auth.getName());
        return ResponseEntity.ok(reportService.getWeeklyReport(user));
    }

    @GetMapping("/monthly")
    public ResponseEntity<ReportDtos.ReportSummaryDto> monthly(Authentication auth) {
        User user = authService.requireUserByEmail(auth.getName());
        return ResponseEntity.ok(reportService.getMonthlyReport(user));
    }

    @GetMapping("/vitals")
    public ResponseEntity<ReportDtos.ReportSummaryDto> vitalsReport(
            Authentication auth,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to
    ) {
        User user = authService.requireUserByEmail(auth.getName());
        return ResponseEntity.ok(reportService.buildReport(user, "Vital Signs Summary", from, to));
    }

    @GetMapping("/medications")
    public ResponseEntity<ReportDtos.ReportSummaryDto> medicationsReport(
            Authentication auth,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to
    ) {
        User user = authService.requireUserByEmail(auth.getName());
        return ResponseEntity.ok(reportService.buildReport(user, "Medication Adherence Summary", from, to));
    }

    @GetMapping("/export")
    public ResponseEntity<byte[]> exportPdf(
            Authentication auth,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to
    ) {
        User user = authService.requireUserByEmail(auth.getName());
        byte[] pdfBytes = reportService.exportPdf(user, from, to);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"health-diary-report.pdf\"")
                .contentType(MediaType.APPLICATION_PDF)
                .body(pdfBytes);
    }
}
