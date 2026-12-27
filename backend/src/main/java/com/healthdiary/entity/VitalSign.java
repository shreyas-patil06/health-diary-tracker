package com.healthdiary.entity;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDateTime;

@Entity
@Table(name = "vital_signs")
public class VitalSign {

    public enum VitalType {
        BLOOD_PRESSURE, HEART_RATE, TEMPERATURE, BLOOD_SUGAR, WEIGHT_HEIGHT
    }

    public enum TempUnit { C, F }

    public enum SugarType { FASTING, POST_MEAL, RANDOM }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private VitalType type;

    private Integer systolic;
    private Integer diastolic;

    @Column(name = "heart_rate")
    private Integer heartRate;

    @Column(precision = 5, scale = 2)
    private BigDecimal temperature;

    @Enumerated(EnumType.STRING)
    @Column(name = "temp_unit")
    private TempUnit tempUnit = TempUnit.C;

    @Column(name = "blood_sugar", precision = 6, scale = 2)
    private BigDecimal bloodSugar;

    @Column(name = "sugar_unit", length = 12)
    private String sugarUnit = "mg/dL";

    @Enumerated(EnumType.STRING)
    @Column(name = "sugar_type")
    private SugarType sugarType;

    @Column(name = "weight_kg", precision = 5, scale = 2)
    private BigDecimal weightKg;

    @Column(name = "height_cm", precision = 5, scale = 2)
    private BigDecimal heightCm;

    @Column(precision = 4, scale = 1)
    private BigDecimal bmi;

    @Column(length = 500)
    private String notes = "";

    @Column(name = "measured_at", nullable = false)
    private LocalDateTime measuredAt;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    protected void onCreate() {
        Instant now = Instant.now();
        this.createdAt = now;
        this.updatedAt = now;
    }

    @PreUpdate
    protected void onUpdate() {
        this.updatedAt = Instant.now();
    }

    public Long getId() { return id; }
    public User getUser() { return user; }
    public void setUser(User user) { this.user = user; }
    public VitalType getType() { return type; }
    public void setType(VitalType type) { this.type = type; }
    public Integer getSystolic() { return systolic; }
    public void setSystolic(Integer systolic) { this.systolic = systolic; }
    public Integer getDiastolic() { return diastolic; }
    public void setDiastolic(Integer diastolic) { this.diastolic = diastolic; }
    public Integer getHeartRate() { return heartRate; }
    public void setHeartRate(Integer heartRate) { this.heartRate = heartRate; }
    public BigDecimal getTemperature() { return temperature; }
    public void setTemperature(BigDecimal temperature) { this.temperature = temperature; }
    public TempUnit getTempUnit() { return tempUnit; }
    public void setTempUnit(TempUnit tempUnit) { this.tempUnit = tempUnit; }
    public BigDecimal getBloodSugar() { return bloodSugar; }
    public void setBloodSugar(BigDecimal bloodSugar) { this.bloodSugar = bloodSugar; }
    public String getSugarUnit() { return sugarUnit; }
    public void setSugarUnit(String sugarUnit) { this.sugarUnit = sugarUnit; }
    public SugarType getSugarType() { return sugarType; }
    public void setSugarType(SugarType sugarType) { this.sugarType = sugarType; }
    public BigDecimal getWeightKg() { return weightKg; }
    public void setWeightKg(BigDecimal weightKg) { this.weightKg = weightKg; }
    public BigDecimal getHeightCm() { return heightCm; }
    public void setHeightCm(BigDecimal heightCm) { this.heightCm = heightCm; }
    public BigDecimal getBmi() { return bmi; }
    public void setBmi(BigDecimal bmi) { this.bmi = bmi; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
    public LocalDateTime getMeasuredAt() { return measuredAt; }
    public void setMeasuredAt(LocalDateTime measuredAt) { this.measuredAt = measuredAt; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
}
