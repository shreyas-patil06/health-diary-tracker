package com.healthdiary.dto;

import com.healthdiary.entity.VitalSign;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDateTime;

public final class VitalDtos {

    private VitalDtos() {}

    public record VitalRequest(
            @NotNull(message = "Vital sign type is required.")
            VitalSign.VitalType type,

            @Min(value = 40, message = "Systolic must be at least 40 mmHg.")
            @Max(value = 300, message = "Systolic must be at most 300 mmHg.")
            Integer systolic,

            @Min(value = 20, message = "Diastolic must be at least 20 mmHg.")
            @Max(value = 200, message = "Diastolic must be at most 200 mmHg.")
            Integer diastolic,

            @Min(value = 20, message = "Heart rate must be at least 20 bpm.")
            @Max(value = 260, message = "Heart rate must be at most 260 bpm.")
            Integer heartRate,

            @DecimalMin(value = "30.0", message = "Temperature is below valid range.")
            @DecimalMax(value = "115.0", message = "Temperature is above valid range.")
            BigDecimal temperature,

            VitalSign.TempUnit tempUnit,

            @DecimalMin(value = "1.0", message = "Blood sugar must be positive.")
            @DecimalMax(value = "1000.0", message = "Blood sugar exceeds valid range.")
            BigDecimal bloodSugar,

            @Size(max = 12)
            String sugarUnit,

            VitalSign.SugarType sugarType,

            @DecimalMin(value = "1.0", message = "Weight must be at least 1 kg.")
            @DecimalMax(value = "500.0", message = "Weight must be at most 500 kg.")
            BigDecimal weightKg,

            @DecimalMin(value = "30.0", message = "Height must be at least 30 cm.")
            @DecimalMax(value = "300.0", message = "Height must be at most 300 cm.")
            BigDecimal heightCm,

            @Size(max = 500)
            String notes,

            @NotNull(message = "Measurement date and time is required.")
            LocalDateTime measuredAt
    ) {}

    public record VitalDto(
            Long id,
            VitalSign.VitalType type,
            Integer systolic,
            Integer diastolic,
            Integer heartRate,
            BigDecimal temperature,
            VitalSign.TempUnit tempUnit,
            BigDecimal bloodSugar,
            String sugarUnit,
            VitalSign.SugarType sugarType,
            BigDecimal weightKg,
            BigDecimal heightCm,
            BigDecimal bmi,
            String notes,
            LocalDateTime measuredAt,
            Instant createdAt,
            Instant updatedAt
    ) {
        public static VitalDto from(VitalSign v) {
            return new VitalDto(
                    v.getId(),
                    v.getType(),
                    v.getSystolic(),
                    v.getDiastolic(),
                    v.getHeartRate(),
                    v.getTemperature(),
                    v.getTempUnit(),
                    v.getBloodSugar(),
                    v.getSugarUnit(),
                    v.getSugarType(),
                    v.getWeightKg(),
                    v.getHeightCm(),
                    v.getBmi(),
                    v.getNotes(),
                    v.getMeasuredAt(),
                    v.getCreatedAt(),
                    v.getUpdatedAt()
            );
        }
    }
}
