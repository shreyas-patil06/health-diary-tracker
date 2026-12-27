package com.healthdiary.dto;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public final class ReportDtos {

    private ReportDtos() {}

    public record HistoryDto(
            List<VitalDtos.VitalDto> vitals,
            List<ReminderDtos.MedicationHistoryDto> medications
    ) {}

    public record VitalAveragesDto(
            BigDecimal avgSystolic,
            BigDecimal avgDiastolic,
            BigDecimal avgHeartRate,
            BigDecimal avgTemperatureC,
            BigDecimal avgBloodSugarMgDl,
            BigDecimal latestWeightKg,
            BigDecimal latestBmi,
            long totalReadings
    ) {}

    public record AdherenceSummaryDto(
            long takenCount,
            long skippedCount,
            long missedCount,
            long totalLogged,
            BigDecimal adherencePercent
    ) {}

    public record ReportSummaryDto(
            String periodLabel,
            LocalDate fromDate,
            LocalDate toDate,
            VitalAveragesDto vitalAverages,
            AdherenceSummaryDto adherence,
            List<VitalDtos.VitalDto> vitals,
            List<ReminderDtos.MedicationHistoryDto> medicationHistory
    ) {}
}
