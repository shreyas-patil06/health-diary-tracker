package com.healthdiary.dto;

import com.healthdiary.entity.MedicationHistory;
import com.healthdiary.entity.MedicationReminder;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;

public final class ReminderDtos {

    private ReminderDtos() {}

    public record ReminderRequest(
            @NotNull(message = "Medication ID is required.")
            Long medicationId,

            @NotNull(message = "Reminder time is required.")
            LocalTime reminderTime,

            @Size(max = 60)
            String daysLabel,

            Boolean enabled
    ) {}

    public record ReminderDto(
            Long id,
            Long medicationId,
            String medicationName,
            String dosage,
            String dosageUnit,
            LocalTime reminderTime,
            String daysLabel,
            boolean enabled,
            Instant createdAt
    ) {
        public static ReminderDto from(MedicationReminder r) {
            return new ReminderDto(
                    r.getId(),
                    r.getMedication().getId(),
                    r.getMedication().getName(),
                    r.getMedication().getDosage(),
                    r.getMedication().getDosageUnit(),
                    r.getReminderTime(),
                    r.getDaysLabel(),
                    r.isEnabled(),
                    r.getCreatedAt()
            );
        }
    }

    public record ScheduleItemDto(
            Long reminderId,
            Long medicationId,
            String medicationName,
            String dosage,
            String dosageUnit,
            String instructions,
            LocalDate scheduledDate,
            LocalTime scheduledTime,
            String daysLabel,
            String status
    ) {}

    public record LogDoseRequest(
            LocalDate scheduledDate,
            @Size(max = 300)
            String notes
    ) {}

    public record MedicationHistoryDto(
            Long id,
            Long medicationId,
            String medicationName,
            String dosage,
            String dosageUnit,
            Long reminderId,
            LocalDate scheduledDate,
            LocalTime scheduledTime,
            MedicationHistory.Status status,
            String notes,
            Instant recordedAt
    ) {
        public static MedicationHistoryDto from(MedicationHistory h) {
            return new MedicationHistoryDto(
                    h.getId(),
                    h.getMedication().getId(),
                    h.getMedication().getName(),
                    h.getMedication().getDosage(),
                    h.getMedication().getDosageUnit(),
                    h.getReminder() != null ? h.getReminder().getId() : null,
                    h.getScheduledDate(),
                    h.getScheduledTime(),
                    h.getStatus(),
                    h.getNotes(),
                    h.getRecordedAt()
            );
        }
    }
}
