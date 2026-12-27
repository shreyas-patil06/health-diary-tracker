package com.healthdiary.dto;

import com.healthdiary.entity.Medication;
import com.healthdiary.entity.MedicationReminder;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;

public final class MedicationDtos {

    private MedicationDtos() {}

    public record MedicationRequest(
            @NotBlank(message = "Medication name is required.")
            @Size(max = 140)
            String name,

            @Size(max = 80)
            String category,

            @NotBlank(message = "Dosage is required.")
            @Size(max = 40)
            String dosage,

            @Size(max = 30)
            String dosageUnit,

            @Size(max = 80)
            String frequency,

            @Size(max = 80)
            String timing,

            @NotNull(message = "Start date is required.")
            LocalDate startDate,

            LocalDate endDate,

            @Size(max = 300)
            String instructions,

            @Size(max = 500)
            String notes,

            Boolean active
    ) {}

    public record ReminderBriefDto(
            Long id,
            LocalTime reminderTime,
            String daysLabel,
            boolean enabled
    ) {
        public static ReminderBriefDto from(MedicationReminder r) {
            return new ReminderBriefDto(
                    r.getId(),
                    r.getReminderTime(),
                    r.getDaysLabel(),
                    r.isEnabled()
            );
        }
    }

    public record MedicationDto(
            Long id,
            String name,
            String category,
            String dosage,
            String dosageUnit,
            String frequency,
            String timing,
            LocalDate startDate,
            LocalDate endDate,
            String instructions,
            String notes,
            boolean active,
            List<ReminderBriefDto> reminders,
            Instant createdAt,
            Instant updatedAt
    ) {
        public static MedicationDto from(Medication m) {
            List<ReminderBriefDto> reminderDtos = m.getReminders() == null
                    ? List.of()
                    : m.getReminders().stream().map(ReminderBriefDto::from).toList();
            return new MedicationDto(
                    m.getId(),
                    m.getName(),
                    m.getCategory(),
                    m.getDosage(),
                    m.getDosageUnit(),
                    m.getFrequency(),
                    m.getTiming(),
                    m.getStartDate(),
                    m.getEndDate(),
                    m.getInstructions(),
                    m.getNotes(),
                    m.isActive(),
                    reminderDtos,
                    m.getCreatedAt(),
                    m.getUpdatedAt()
            );
        }
    }
}
