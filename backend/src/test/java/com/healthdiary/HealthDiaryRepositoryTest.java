package com.healthdiary;

import com.healthdiary.entity.Medication;
import com.healthdiary.entity.MedicationReminder;
import com.healthdiary.entity.User;
import com.healthdiary.entity.VitalSign;
import com.healthdiary.repository.MedicationReminderRepository;
import com.healthdiary.repository.MedicationRepository;
import com.healthdiary.repository.UserRepository;
import com.healthdiary.repository.VitalSignRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;

import static org.junit.jupiter.api.Assertions.*;

@DataJpaTest
class HealthDiaryRepositoryTest {

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private VitalSignRepository vitalSignRepository;

    @Autowired
    private MedicationRepository medicationRepository;

    @Autowired
    private MedicationReminderRepository reminderRepository;

    @Test
    void enforcesOwnershipScopedVitalQueries() {
        User alice = createUser("alice@example.com", "Alice");
        User bob = createUser("bob@example.com", "Bob");

        VitalSign vital = new VitalSign();
        vital.setUser(alice);
        vital.setType(VitalSign.VitalType.HEART_RATE);
        vital.setHeartRate(72);
        vital.setMeasuredAt(LocalDateTime.now());
        VitalSign saved = vitalSignRepository.save(vital);

        assertTrue(vitalSignRepository.findByIdAndUserId(saved.getId(), alice.getId()).isPresent());
        assertTrue(vitalSignRepository.findByIdAndUserId(saved.getId(), bob.getId()).isEmpty());
    }

    @Test
    void detectsDuplicateMedicationReminderTime() {
        User alice = createUser("alice2@example.com", "Alice");

        Medication med = new Medication();
        med.setUser(alice);
        med.setName("Vitamin D");
        med.setDosage("1000");
        med.setDosageUnit("IU");
        med.setStartDate(LocalDate.now());
        Medication savedMed = medicationRepository.save(med);

        MedicationReminder reminder = new MedicationReminder();
        reminder.setUser(alice);
        reminder.setMedication(savedMed);
        reminder.setReminderTime(LocalTime.of(8, 0));
        reminderRepository.save(reminder);

        assertTrue(reminderRepository.existsByMedicationIdAndReminderTime(savedMed.getId(), LocalTime.of(8, 0)));
        assertFalse(reminderRepository.existsByMedicationIdAndReminderTime(savedMed.getId(), LocalTime.of(20, 0)));
    }

    private User createUser(String email, String name) {
        User u = new User();
        u.setFullName(name);
        u.setEmail(email);
        u.setPasswordHash("bcrypt-placeholder-hash");
        u.setRole(User.Role.USER);
        return userRepository.save(u);
    }
}
