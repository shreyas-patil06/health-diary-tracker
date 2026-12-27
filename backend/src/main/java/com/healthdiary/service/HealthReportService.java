package com.healthdiary.service;

import com.healthdiary.dto.ReminderDtos;
import com.healthdiary.dto.ReportDtos;
import com.healthdiary.dto.VitalDtos;
import com.healthdiary.entity.MedicationHistory;
import com.healthdiary.entity.User;
import com.healthdiary.entity.VitalSign;
import com.healthdiary.exception.BadRequestException;
import com.healthdiary.repository.MedicationHistoryRepository;
import com.healthdiary.repository.VitalSignRepository;
import com.lowagie.text.Document;
import com.lowagie.text.Element;
import com.lowagie.text.Font;
import com.lowagie.text.FontFactory;
import com.lowagie.text.PageSize;
import com.lowagie.text.Paragraph;
import com.lowagie.text.Phrase;
import com.lowagie.text.pdf.PdfPCell;
import com.lowagie.text.pdf.PdfPTable;
import com.lowagie.text.pdf.PdfWriter;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.awt.Color;
import java.io.ByteArrayOutputStream;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Objects;

@Service
public class HealthReportService {

    private static final Color BRAND_GREEN = new Color(14, 107, 58);
    private static final Color SOFT_MINT = new Color(227, 243, 234);
    private static final DateTimeFormatter DT_FMT = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm");

    private final VitalSignRepository vitalSignRepository;
    private final MedicationHistoryRepository medicationHistoryRepository;
    private final Clock clock;

    public HealthReportService(
            VitalSignRepository vitalSignRepository,
            MedicationHistoryRepository medicationHistoryRepository,
            Clock clock
    ) {
        this.vitalSignRepository = vitalSignRepository;
        this.medicationHistoryRepository = medicationHistoryRepository;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public ReportDtos.ReportSummaryDto getWeeklyReport(User user) {
        LocalDate end = LocalDate.now(clock);
        LocalDate start = end.minusDays(6);
        return buildReport(user, "Last 7 Days", start, end);
    }

    @Transactional(readOnly = true)
    public ReportDtos.ReportSummaryDto getMonthlyReport(User user) {
        LocalDate end = LocalDate.now(clock);
        LocalDate start = end.minusDays(29);
        return buildReport(user, "Last 30 Days", start, end);
    }

    @Transactional(readOnly = true)
    public ReportDtos.ReportSummaryDto buildReport(User user, String label, LocalDate from, LocalDate to) {
        if (from == null || to == null) {
            throw new BadRequestException("Start and end dates are required.");
        }
        if (to.isBefore(from)) {
            throw new BadRequestException("End date cannot be earlier than start date.");
        }

        List<VitalSign> vitals = vitalSignRepository.findByUserIdAndMeasuredAtBetweenOrderByMeasuredAtAsc(
                user.getId(), from.atStartOfDay(), to.atTime(LocalTime.MAX)
        );
        List<MedicationHistory> medHistory = medicationHistoryRepository
                .findByUserIdAndScheduledDateBetweenOrderByScheduledDateDescScheduledTimeDesc(user.getId(), from, to);

        ReportDtos.VitalAveragesDto averages = computeVitalAverages(vitals);
        ReportDtos.AdherenceSummaryDto adherence = computeAdherence(medHistory);

        return new ReportDtos.ReportSummaryDto(
                label,
                from,
                to,
                averages,
                adherence,
                vitals.stream().map(VitalDtos.VitalDto::from).toList(),
                medHistory.stream().map(ReminderDtos.MedicationHistoryDto::from).toList()
        );
    }

    @Transactional(readOnly = true)
    public byte[] exportPdf(User user, LocalDate from, LocalDate to) {
        LocalDate end = to != null ? to : LocalDate.now(clock);
        LocalDate start = from != null ? from : end.minusDays(29);
        ReportDtos.ReportSummaryDto report = buildReport(user, "Health Summary Report", start, end);

        ByteArrayOutputStream out = new ByteArrayOutputStream();
        Document doc = new Document(PageSize.A4, 36, 36, 40, 40);
        try {
            PdfWriter.getInstance(doc, out);
            doc.open();

            Font titleFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 18, BRAND_GREEN);
            Font headingFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 12, BRAND_GREEN);
            Font bodyFont = FontFactory.getFont(FontFactory.HELVETICA, 9.5f, Color.DARK_GRAY);
            Font noteFont = FontFactory.getFont(FontFactory.HELVETICA_OBLIQUE, 8, Color.GRAY);

            Paragraph title = new Paragraph("Health Diary Tracker — Personal Health Report", titleFont);
            title.setSpacingAfter(4);
            doc.add(title);

            doc.add(new Paragraph("Account: " + safeText(user.getFullName()) + " (" + safeText(user.getEmail()) + ")", bodyFont));
            doc.add(new Paragraph("Period: " + start + " to " + end, bodyFont));
            doc.add(new Paragraph("Informational summary only. Not a medical diagnosis or prescription.", noteFont));
            doc.add(new Paragraph(" "));

            doc.add(new Paragraph("Summary Averages & Adherence", headingFont));
            PdfPTable summaryTable = new PdfPTable(4);
            summaryTable.setWidthPercentage(100);
            summaryTable.setSpacingBefore(6);
            summaryTable.setSpacingAfter(12);

            addHeaderCell(summaryTable, "Metric");
            addHeaderCell(summaryTable, "Value");
            addHeaderCell(summaryTable, "Medication Adherence");
            addHeaderCell(summaryTable, "Count");

            ReportDtos.VitalAveragesDto avg = report.vitalAverages();
            ReportDtos.AdherenceSummaryDto adh = report.adherence();
            addCell(summaryTable, "Avg Blood Pressure");
            addCell(summaryTable, formatBp(avg.avgSystolic(), avg.avgDiastolic()));
            addCell(summaryTable, "Taken");
            addCell(summaryTable, String.valueOf(adh.takenCount()));

            addCell(summaryTable, "Avg Heart Rate");
            addCell(summaryTable, avg.avgHeartRate() != null ? avg.avgHeartRate() + " bpm" : "—");
            addCell(summaryTable, "Skipped");
            addCell(summaryTable, String.valueOf(adh.skippedCount()));

            addCell(summaryTable, "Avg Temperature");
            addCell(summaryTable, avg.avgTemperatureC() != null ? avg.avgTemperatureC() + " °C" : "—");
            addCell(summaryTable, "Missed");
            addCell(summaryTable, String.valueOf(adh.missedCount()));

            addCell(summaryTable, "Avg Blood Sugar");
            addCell(summaryTable, avg.avgBloodSugarMgDl() != null ? avg.avgBloodSugarMgDl() + " mg/dL" : "—");
            addCell(summaryTable, "Adherence Rate");
            addCell(summaryTable, adh.adherencePercent() != null ? adh.adherencePercent() + "%" : "—");
            doc.add(summaryTable);

            doc.add(new Paragraph("Vital Sign Records (" + report.vitals().size() + ")", headingFont));
            if (report.vitals().isEmpty()) {
                doc.add(new Paragraph("No vital sign readings recorded for this period.", bodyFont));
            } else {
                PdfPTable vTable = new PdfPTable(4);
                vTable.setWidthPercentage(100);
                vTable.setSpacingBefore(6);
                vTable.setWidths(new float[]{24f, 22f, 26f, 28f});
                addHeaderCell(vTable, "Date & Time");
                addHeaderCell(vTable, "Type");
                addHeaderCell(vTable, "Reading");
                addHeaderCell(vTable, "Notes");

                for (VitalDtos.VitalDto v : report.vitals()) {
                    addCell(vTable, v.measuredAt() != null ? v.measuredAt().format(DT_FMT) : "—");
                    addCell(vTable, v.type().name().replace('_', ' '));
                    addCell(vTable, formatVitalValue(v));
                    addCell(vTable, safeText(v.notes()));
                }
                doc.add(vTable);
            }

            doc.add(new Paragraph(" "));
            doc.add(new Paragraph("Medication History (" + report.medicationHistory().size() + ")", headingFont));
            if (report.medicationHistory().isEmpty()) {
                doc.add(new Paragraph("No medication dose logs recorded for this period.", bodyFont));
            } else {
                PdfPTable mTable = new PdfPTable(4);
                mTable.setWidthPercentage(100);
                mTable.setSpacingBefore(6);
                mTable.setWidths(new float[]{20f, 34f, 18f, 28f});
                addHeaderCell(mTable, "Date / Time");
                addHeaderCell(mTable, "Medication");
                addHeaderCell(mTable, "Status");
                addHeaderCell(mTable, "Notes");

                for (ReminderDtos.MedicationHistoryDto h : report.medicationHistory()) {
                    addCell(mTable, h.scheduledDate() + " " + h.scheduledTime());
                    addCell(mTable, safeText(h.medicationName()) + " (" + safeText(h.dosage()) + " " + safeText(h.dosageUnit()) + ")");
                    addCell(mTable, h.status().name());
                    addCell(mTable, safeText(h.notes()));
                }
                doc.add(mTable);
            }
        } finally {
            if (doc.isOpen()) {
                doc.close();
            }
        }
        return out.toByteArray();
    }

    private ReportDtos.VitalAveragesDto computeVitalAverages(List<VitalSign> vitals) {
        BigDecimal avgSys = avgIntegers(vitals.stream().map(VitalSign::getSystolic).filter(Objects::nonNull).toList());
        BigDecimal avgDia = avgIntegers(vitals.stream().map(VitalSign::getDiastolic).filter(Objects::nonNull).toList());
        BigDecimal avgHr = avgIntegers(vitals.stream().map(VitalSign::getHeartRate).filter(Objects::nonNull).toList());

        List<BigDecimal> tempsC = vitals.stream()
                .filter(v -> v.getTemperature() != null)
                .map(v -> v.getTempUnit() == VitalSign.TempUnit.F
                        ? v.getTemperature().subtract(BigDecimal.valueOf(32))
                                .multiply(BigDecimal.valueOf(5))
                                .divide(BigDecimal.valueOf(9), 2, RoundingMode.HALF_UP)
                        : v.getTemperature())
                .toList();

        List<BigDecimal> sugarsMgDl = vitals.stream()
                .filter(v -> v.getBloodSugar() != null)
                .map(v -> "mmol/L".equalsIgnoreCase(v.getSugarUnit())
                        ? v.getBloodSugar().multiply(BigDecimal.valueOf(18.0182)).setScale(1, RoundingMode.HALF_UP)
                        : v.getBloodSugar())
                .toList();

        BigDecimal latestWeight = null;
        BigDecimal latestBmi = null;
        for (int i = vitals.size() - 1; i >= 0; i--) {
            VitalSign v = vitals.get(i);
            if (latestWeight == null && v.getWeightKg() != null) latestWeight = v.getWeightKg();
            if (latestBmi == null && v.getBmi() != null) latestBmi = v.getBmi();
            if (latestWeight != null && latestBmi != null) break;
        }

        return new ReportDtos.VitalAveragesDto(
                avgSys,
                avgDia,
                avgHr,
                avgDecimals(tempsC, 1),
                avgDecimals(sugarsMgDl, 1),
                latestWeight,
                latestBmi,
                vitals.size()
        );
    }

    private ReportDtos.AdherenceSummaryDto computeAdherence(List<MedicationHistory> history) {
        long taken = history.stream().filter(h -> h.getStatus() == MedicationHistory.Status.TAKEN).count();
        long skipped = history.stream().filter(h -> h.getStatus() == MedicationHistory.Status.SKIPPED).count();
        long missed = history.stream().filter(h -> h.getStatus() == MedicationHistory.Status.MISSED).count();
        long total = history.size();
        BigDecimal pct = total == 0
                ? null
                : BigDecimal.valueOf(taken * 100.0 / total).setScale(1, RoundingMode.HALF_UP);
        return new ReportDtos.AdherenceSummaryDto(taken, skipped, missed, total, pct);
    }

    private BigDecimal avgIntegers(List<Integer> values) {
        if (values.isEmpty()) return null;
        double avg = values.stream().mapToInt(Integer::intValue).average().orElse(0);
        return BigDecimal.valueOf(avg).setScale(1, RoundingMode.HALF_UP);
    }

    private BigDecimal avgDecimals(List<BigDecimal> values, int scale) {
        if (values.isEmpty()) return null;
        BigDecimal sum = values.stream().reduce(BigDecimal.ZERO, BigDecimal::add);
        return sum.divide(BigDecimal.valueOf(values.size()), scale, RoundingMode.HALF_UP);
    }

    private String formatBp(BigDecimal sys, BigDecimal dia) {
        if (sys == null || dia == null) return "—";
        return sys.setScale(0, RoundingMode.HALF_UP) + "/" + dia.setScale(0, RoundingMode.HALF_UP) + " mmHg";
    }

    private String formatVitalValue(VitalDtos.VitalDto v) {
        return switch (v.type()) {
            case BLOOD_PRESSURE -> v.systolic() + "/" + v.diastolic() + " mmHg";
            case HEART_RATE -> v.heartRate() + " bpm";
            case TEMPERATURE -> v.temperature() + " °" + (v.tempUnit() != null ? v.tempUnit().name() : "C");
            case BLOOD_SUGAR -> v.bloodSugar() + " " + safeText(v.sugarUnit());
            case WEIGHT_HEIGHT -> (v.weightKg() != null ? v.weightKg() + " kg" : "")
                    + (v.bmi() != null ? " (BMI " + v.bmi() + ")" : "");
        };
    }

    private void addHeaderCell(PdfPTable table, String text) {
        PdfPCell cell = new PdfPCell(new Phrase(text, FontFactory.getFont(FontFactory.HELVETICA_BOLD, 9, BRAND_GREEN)));
        cell.setBackgroundColor(SOFT_MINT);
        cell.setPadding(6);
        cell.setHorizontalAlignment(Element.ALIGN_LEFT);
        table.addCell(cell);
    }

    private void addCell(PdfPTable table, String text) {
        PdfPCell cell = new PdfPCell(new Phrase(text == null || text.isBlank() ? "—" : text,
                FontFactory.getFont(FontFactory.HELVETICA, 8.5f, Color.DARK_GRAY)));
        cell.setPadding(5);
        table.addCell(cell);
    }

    private String safeText(String value) {
        return value == null ? "" : value;
    }
}
